import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  AlertCircle,
  SwitchCamera,
  Signal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  ICE_SERVERS,
  subscribeToCallSession,
  setCallOffer,
  answerCall,
  rejectCall,
  endCall,
  markCallMissed,
  addCallIceCandidate,
} from '../../services/callService';
import { getCallMediaStream, MediaAcquisitionResult } from '../../utils/media';
import { soundManager } from '../../utils/sound';
import { CallSession } from '../../types';

interface CallModalProps {
  incomingCall: CallSession | null;
  activeCallId: string | null;
  onAcceptCall?: (callId: string) => void;
  onClose: () => void;
}

export const CallModal: React.FC<CallModalProps> = ({
  incomingCall,
  activeCallId,
  onAcceptCall,
  onClose,
}) => {
  const { currentUser } = useAuth();
  const [callSession, setCallSession] = useState<CallSession | null>(incomingCall);
  const [callDuration, setCallDuration] = useState(0);
  const [callStatus, setCallStatus] = useState<'ringing' | 'connecting' | 'connected' | 'reconnecting'>('ringing');
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [hasAcceptedLocally, setHasAcceptedLocally] = useState(false);
  const [localStreamVersion, setLocalStreamVersion] = useState(0);
  const [hasRemoteVideoTrack, setHasRemoteVideoTrack] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);

  // Audio/Video control states
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);

  // References (kept stable so parent re-renders never reset WebRTC or Firestore listeners)
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedIceCandidatesRef = useRef<Set<string>>(new Set());
  const hasAcceptedRef = useRef<boolean>(false);
  const answerSentRef = useRef<boolean>(false);
  const signalingBusyRef = useRef<boolean>(false);
  const callSessionRef = useRef<CallSession | null>(incomingCall);
  const callDurationRef = useRef<number>(0);
  const isCleanedUpRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  const onAcceptCallRef = useRef(onAcceptCall);

  // Lock the call ID for this modal session so incomingCall turning null never loses the call
  const lockedCallIdRef = useRef<string | null>(activeCallId || incomingCall?.id || null);
  if (!lockedCallIdRef.current && (activeCallId || incomingCall?.id)) {
    lockedCallIdRef.current = activeCallId || incomingCall?.id || null;
  }

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onAcceptCallRef.current = onAcceptCall;
  }, [onAcceptCall]);

  useEffect(() => {
    callSessionRef.current = callSession;
  }, [callSession]);

  useEffect(() => {
    callDurationRef.current = callDuration;
  }, [callDuration]);

  // Cleanup helper (safe to call multiple times)
  const cleanUpCall = useCallback(() => {
    if (isCleanedUpRef.current) return;
    isCleanedUpRef.current = true;

    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => track.stop());
      remoteStreamRef.current = null;
    }
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.ontrack = null;
        peerConnectionRef.current.onicecandidate = null;
        peerConnectionRef.current.oniceconnectionstatechange = null;
        peerConnectionRef.current.onconnectionstatechange = null;
        peerConnectionRef.current.close();
      } catch {
        // ignore close error
      }
      peerConnectionRef.current = null;
    }
    processedIceCandidatesRef.current.clear();
  }, []);

  // Always release hardware & peer connection on unmount
  useEffect(() => {
    isCleanedUpRef.current = false;
    return () => {
      cleanUpCall();
    };
  }, [cleanUpCall]);

  // End call cleanly if user closes browser tab mid-call
  useEffect(() => {
    const handleBeforeUnload = () => {
      const latest = callSessionRef.current;
      if (!latest || latest.status === 'ended' || latest.status === 'rejected' || latest.status === 'missed') {
        return;
      }
      if (currentUser?.uid === latest.callerId && latest.status === 'ringing') {
        markCallMissed({
          callId: latest.id,
          callerId: latest.callerId,
          callerName: latest.callerName,
          callerPhotoURL: latest.callerPhotoURL,
          receiverId: latest.receiverId,
          type: latest.type,
        }).catch(() => {});
      } else {
        endCall(latest.id, callDurationRef.current).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentUser?.uid]);

  // Helper: safely play remote audio element and detect autoplay block
  const ensureRemoteAudioPlays = useCallback(async () => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl || !remoteStreamRef.current) return;
    if (audioEl.srcObject !== remoteStreamRef.current) {
      audioEl.srcObject = remoteStreamRef.current;
    }
    audioEl.muted = isSpeakerMuted;
    try {
      await audioEl.play();
      setAudioBlocked(false);
    } catch {
      setAudioBlocked(true);
    }
  }, [isSpeakerMuted]);

  // Helper: flush queued ICE candidates only after remoteDescription is set
  const flushRemoteIceCandidates = useCallback(
    async (pc: RTCPeerConnection, session: CallSession, isCallerRole: boolean) => {
      if (!pc.remoteDescription || pc.signalingState === 'closed') return;
      if (!session.iceCandidates || session.iceCandidates.length === 0) return;

      const targetRole = isCallerRole ? 'receiver' : 'caller';
      for (const candData of session.iceCandidates as Array<{
        role?: string;
        candidate?: string;
        sdpMid?: string | null;
        sdpMLineIndex?: number | null;
      }>) {
        if (candData.role === targetRole && candData.candidate) {
          const key = `${candData.role}_${candData.candidate}_${candData.sdpMLineIndex ?? ''}`;
          if (!processedIceCandidatesRef.current.has(key)) {
            processedIceCandidatesRef.current.add(key);
            try {
              await pc.addIceCandidate(
                new RTCIceCandidate({
                  candidate: candData.candidate,
                  sdpMid: candData.sdpMid ?? undefined,
                  sdpMLineIndex: candData.sdpMLineIndex ?? undefined,
                })
              );
            } catch (err) {
              console.warn('Skipped stale ICE candidate:', err);
            }
          }
        }
      }
    },
    []
  );

  // Helper: attach remote tracks safely without duplicate audio output
  const attachRemoteTrack = useCallback(
    (remoteStream: MediaStream, track: MediaStreamTrack) => {
      if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
      }

      if (track.kind === 'video') {
        setHasRemoteVideoTrack(track.readyState === 'live');
        track.onunmute = () => setHasRemoteVideoTrack(true);
        track.onended = () => {
          const stillHasLiveVideo = remoteStream
            .getVideoTracks()
            .some((t) => t.id !== track.id && t.readyState === 'live');
          setHasRemoteVideoTrack(stillHasLiveVideo);
        };
      }

      if (remoteVideoRef.current) {
        // Keep <video> muted so <audio> handles sound cleanly with zero echo/duplication
        remoteVideoRef.current.muted = true;
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.play().catch(() => {});
      }

      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.muted = isSpeakerMuted;
        remoteAudioRef.current
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true));
      }
    },
    [isSpeakerMuted]
  );

  // Helper: bind RTCPeerConnection lifecycle observers
  const bindPeerConnectionObservers = useCallback(
    (pc: RTCPeerConnection, remoteStream: MediaStream, callId: string, role: 'caller' | 'receiver') => {
      pc.ontrack = (event) => {
        const tracks =
          event.streams && event.streams[0] && event.streams[0].getTracks().length > 0
            ? event.streams[0].getTracks()
            : event.track
            ? [event.track]
            : [];
        tracks.forEach((track) => attachRemoteTrack(remoteStream, track));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && event.candidate.candidate && callId) {
          addCallIceCandidate(callId, event.candidate.toJSON(), role);
        }
      };

      const handleStateUpdate = () => {
        const iceState = pc.iceConnectionState;
        const connState = pc.connectionState;
        if (iceState === 'connected' || iceState === 'completed' || connState === 'connected') {
          setCallStatus('connected');
          setNoticeMsg((prev) =>
            prev?.includes('Peer connection') ? null : prev
          );
        } else if (iceState === 'disconnected' || connState === 'disconnected') {
          setCallStatus('reconnecting');
        } else if (iceState === 'failed' || connState === 'failed') {
          setNoticeMsg('Network route changed. Reconnecting audio & video...');
          setCallStatus('reconnecting');
          try {
            if (typeof pc.restartIce === 'function') {
              pc.restartIce();
            }
          } catch {
            // ignore restartIce errors
          }
        }
      };

      pc.oniceconnectionstatechange = handleStateUpdate;
      pc.onconnectionstatechange = handleStateUpdate;
    },
    [attachRemoteTrack]
  );

  // Sync local video element whenever stream updates or video stage mounts
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
      localVideoRef.current.play().catch(() => {});
    }
  }, [localStreamVersion, callSession?.type, hasAcceptedLocally, isFullscreen]);

  // Sync remote video/audio elements if stage re-renders (e.g. fullscreen toggle or accept)
  useEffect(() => {
    if (remoteStreamRef.current) {
      if (remoteVideoRef.current && remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.muted = true;
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
        remoteVideoRef.current.play().catch(() => {});
      }
      if (remoteAudioRef.current && remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
        remoteAudioRef.current.muted = isSpeakerMuted;
        remoteAudioRef.current
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true));
      }
    }
  }, [isFullscreen, hasAcceptedLocally, callStatus, isSpeakerMuted]);

  const isCaller = Boolean(callSession && currentUser?.uid === callSession.callerId);
  const isIncomingRinging = Boolean(
    callSession?.status === 'ringing' &&
      currentUser?.uid === callSession.receiverId &&
      !hasAcceptedLocally
  );

  // Incoming ringtone (receiver) & outgoing ringback tone (caller)
  useEffect(() => {
    if (!callSession) return;
    if (isIncomingRinging) {
      const stopRingtone = soundManager.playRingtone();
      return () => stopRingtone();
    }
    if (isCaller && callSession.status === 'ringing') {
      const stopRingback = soundManager.playRingbackTone();
      return () => stopRingback();
    }
  }, [isIncomingRinging, isCaller, callSession?.status]);

  // Caller 45-second unanswered ringing timeout -> mark as missed
  useEffect(() => {
    if (!callSession || !isCaller || callSession.status !== 'ringing') {
      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
      return;
    }

    ringTimeoutRef.current = setTimeout(async () => {
      const latest = callSessionRef.current;
      if (latest && latest.status === 'ringing') {
        await markCallMissed({
          callId: latest.id,
          callerId: latest.callerId,
          callerName: latest.callerName,
          callerPhotoURL: latest.callerPhotoURL,
          receiverId: latest.receiverId,
          type: latest.type,
        });
        cleanUpCall();
        onCloseRef.current();
      }
    }, 45000);

    return () => {
      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
    };
  }, [callSession?.id, callSession?.status, isCaller, cleanUpCall]);

  // Subscribe to live call session document (stable subscription using locked callId)
  const targetCallId = lockedCallIdRef.current || activeCallId || incomingCall?.id || null;
  useEffect(() => {
    if (!targetCallId) return;

    const unsubscribe = subscribeToCallSession(targetCallId, (session) => {
      if (!session) {
        cleanUpCall();
        onCloseRef.current();
        return;
      }
      setCallSession(session);

      if (session.status === 'rejected' || session.status === 'ended' || session.status === 'missed') {
        cleanUpCall();
        onCloseRef.current();
      } else if (session.status === 'accepted') {
        setCallStatus((prev) => (prev === 'connected' ? 'connected' : 'connecting'));
        if (!durationTimerRef.current) {
          durationTimerRef.current = setInterval(() => {
            setCallDuration((prev) => prev + 1);
          }, 1000);
        }
      }
    });

    return () => unsubscribe();
  }, [targetCallId, cleanUpCall]);

  // Caller: initialize WebRTC immediately on mount while ringing
  useEffect(() => {
    if (!callSession) return;
    if (currentUser?.uid !== callSession.callerId) return;
    if (peerConnectionRef.current) return;

    let cancelled = false;

    const initCaller = async () => {
      try {
        setCallStatus('ringing');
        const mediaResult: MediaAcquisitionResult = await getCallMediaStream(
          callSession.type,
          callSession.callerName
        );
        if (cancelled || isCleanedUpRef.current) {
          mediaResult.stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = mediaResult.stream;
        setIsVideoDisabled(!mediaResult.hasVideo);
        setLocalStreamVersion((v) => v + 1);

        if (mediaResult.warning) {
          setNoticeMsg(mediaResult.warning);
        }

        const pc = new RTCPeerConnection(ICE_SERVERS);
        peerConnectionRef.current = pc;

        mediaResult.stream.getTracks().forEach((track) => {
          pc.addTrack(track, mediaResult.stream);
        });

        const remoteStream = new MediaStream();
        remoteStreamRef.current = remoteStream;
        bindPeerConnectionObservers(pc, remoteStream, callSession.id, 'caller');

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: callSession.type === 'video',
        });
        await pc.setLocalDescription(offer);
        await setCallOffer(callSession.id, offer);
      } catch (err) {
        console.error('Caller initialization error:', err);
        setNoticeMsg('Could not start media stream. Please allow camera and microphone permissions.');
      }
    };

    initCaller();
    return () => {
      cancelled = true;
    };
  }, [callSession?.id, currentUser?.uid, bindPeerConnectionObservers]);

  // Synchronize remote Offer (receiver), Answer (caller), and ICE candidates with signalingState guards
  useEffect(() => {
    if (!callSession || !peerConnectionRef.current) return;
    const pc = peerConnectionRef.current;
    if (pc.signalingState === 'closed') return;
    const callerRole = currentUser?.uid === callSession.callerId;

    const syncSignaling = async () => {
      if (signalingBusyRef.current) return;
      signalingBusyRef.current = true;
      try {
        // Caller: apply remote answer once receiver accepts
        if (
          callerRole &&
          callSession.answer &&
          !pc.remoteDescription &&
          pc.signalingState === 'have-local-offer'
        ) {
          await pc.setRemoteDescription(new RTCSessionDescription(callSession.answer));
          await flushRemoteIceCandidates(pc, callSession, true);
          return;
        }

        // Receiver: if user clicked Accept before caller's offer arrived, finish handshake now
        if (
          !callerRole &&
          hasAcceptedRef.current &&
          !answerSentRef.current &&
          callSession.offer &&
          pc.signalingState === 'stable'
        ) {
          answerSentRef.current = true;
          await pc.setRemoteDescription(new RTCSessionDescription(callSession.offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await answerCall(callSession.id, answer);
          await flushRemoteIceCandidates(pc, callSession, false);
          return;
        }

        // Flush any newly arrived ICE candidates once remoteDescription is ready
        await flushRemoteIceCandidates(pc, callSession, callerRole);
      } catch (err) {
        console.warn('WebRTC signaling sync warning:', err);
      } finally {
        signalingBusyRef.current = false;
      }
    };

    syncSignaling();
  }, [
    callSession?.offer,
    callSession?.answer,
    callSession?.iceCandidates,
    currentUser?.uid,
    flushRemoteIceCandidates,
  ]);

  // Receiver: Accept Call (promotes call to activeCallId in App BEFORE writing status='accepted'!)
  const handleAcceptCall = async (withVideo = true) => {
    const latestSession = callSessionRef.current || callSession;
    if (!latestSession || isAccepting || hasAcceptedRef.current) return;

    setIsAccepting(true);
    setHasAcceptedLocally(true);
    hasAcceptedRef.current = true;
    setCallStatus('connecting');

    // CRITICAL: Promote this call to activeCallId in App so when Firestore status changes
    // from 'ringing' -> 'accepted', subscribeToIncomingCalls(null) does NOT unmount CallModal!
    if (onAcceptCallRef.current) {
      onAcceptCallRef.current(latestSession.id);
    }

    // Unlock audio element playback inside the user's tap/click gesture (Android/iOS requirement)
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.play().catch(() => {});
    }

    try {
      const mediaResult: MediaAcquisitionResult = await getCallMediaStream(
        withVideo ? 'video' : 'audio',
        latestSession.receiverName
      );

      if (isCleanedUpRef.current) {
        mediaResult.stream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = mediaResult.stream;
      setIsVideoDisabled(!withVideo || !mediaResult.hasVideo);
      setLocalStreamVersion((v) => v + 1);

      if (mediaResult.warning) {
        setNoticeMsg(mediaResult.warning);
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionRef.current = pc;

      mediaResult.stream.getTracks().forEach((track) => {
        pc.addTrack(track, mediaResult.stream);
      });

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;
      bindPeerConnectionObservers(pc, remoteStream, latestSession.id, 'receiver');

      // Re-read the freshest session in case offer arrived while getUserMedia was prompting
      const currentSnap = callSessionRef.current || latestSession;
      if (currentSnap.offer && !answerSentRef.current && pc.signalingState === 'stable') {
        answerSentRef.current = true;
        await pc.setRemoteDescription(new RTCSessionDescription(currentSnap.offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await answerCall(currentSnap.id, answer);
        await flushRemoteIceCandidates(pc, currentSnap, false);
      }
    } catch (err: any) {
      console.error('Accept call error:', err);
      setNoticeMsg('Failed to initialize audio/video stream: ' + (err?.message || 'Permission error'));
    } finally {
      setIsAccepting(false);
    }
  };

  const handleRejectCall = async () => {
    if (callSession) {
      await rejectCall(callSession.id);
    }
    cleanUpCall();
    onCloseRef.current();
  };

  const handleEndCall = async () => {
    if (callSession) {
      if (isCaller && callSession.status === 'ringing') {
        await markCallMissed({
          callId: callSession.id,
          callerId: callSession.callerId,
          callerName: callSession.callerName,
          callerPhotoURL: callSession.callerPhotoURL,
          receiverId: callSession.receiverId,
          type: callSession.type,
        });
      } else {
        await endCall(callSession.id, callDurationRef.current);
      }
    }
    cleanUpCall();
    onCloseRef.current();
  };

  const toggleAudio = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoDisabled(!videoTrack.enabled);
      }
    }
  };

  const switchCamera = async () => {
    if (!localStreamRef.current || isSwitchingCamera) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setNoticeMsg('Camera switching is not supported on this device.');
      return;
    }

    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setIsSwitchingCamera(true);
    try {
      const newVideoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: nextMode } },
      });
      const newVideoTrack = newVideoStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const pc = peerConnectionRef.current;
      if (pc) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newVideoTrack);
        }
      }

      const oldVideoTracks = localStreamRef.current.getVideoTracks();
      oldVideoTracks.forEach((oldTrack) => {
        localStreamRef.current?.removeTrack(oldTrack);
        oldTrack.stop();
      });
      localStreamRef.current.addTrack(newVideoTrack);
      newVideoTrack.enabled = !isVideoDisabled;

      setFacingMode(nextMode);
      setLocalStreamVersion((v) => v + 1);
    } catch {
      setNoticeMsg('Only one camera detected on this device.');
    } finally {
      setIsSwitchingCamera(false);
    }
  };

  const toggleSpeaker = () => {
    const nextMuted = !isSpeakerMuted;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = nextMuted;
      if (!nextMuted) {
        remoteAudioRef.current
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true));
      }
    }
    setIsSpeakerMuted(nextMuted);
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const partnerName =
    callSession?.callerId === currentUser?.uid
      ? callSession?.receiverName
      : callSession?.callerName;

  const partnerPhoto =
    callSession?.callerId === currentUser?.uid
      ? callSession?.receiverPhotoURL
      : callSession?.callerPhotoURL;

  const statusLabel =
    callStatus === 'connected'
      ? formatTime(callDuration)
      : callStatus === 'reconnecting'
      ? 'Reconnecting...'
      : isCaller && callSession?.status === 'ringing'
      ? 'Ringing...'
      : 'Connecting audio & video...';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/90 backdrop-blur-md">
      {/* Single Dedicated Audio Element (video element stays muted to avoid double-audio echo) */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* 1. INCOMING CALL SCREEN */}
      {isIncomingRinging && callSession ? (
        <div className="w-full max-w-sm bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-7 text-center shadow-2xl border border-gray-200 dark:border-gray-800">
          <div className="relative inline-block my-4">
            <img
              src={
                callSession.callerPhotoURL ||
                `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(callSession.callerName)}`
              }
              alt={callSession.callerName}
              referrerPolicy="no-referrer"
              className="w-24 h-24 rounded-full object-cover mx-auto ring-4 ring-indigo-500/35 animate-pulse"
            />
            <span className="absolute bottom-1 right-1 p-2 rounded-full bg-indigo-600 text-white shadow-md">
              {callSession.type === 'video' ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
            </span>
          </div>

          <h3 className="text-xl font-black text-gray-900 dark:text-white">{callSession.callerName}</h3>
          <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold mt-1">
            Incoming HD {callSession.type === 'video' ? 'Video' : 'Voice'} Call on CONNECT NEPAL...
          </p>

          <div className="flex items-center justify-center gap-5 mt-8">
            <button
              type="button"
              onClick={handleRejectCall}
              className="flex flex-col items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-600/30 hover:scale-105 active:scale-95 transition-all">
                <PhoneOff className="w-6 h-6" />
              </div>
              Decline
            </button>

            {callSession.type === 'video' && (
              <button
                type="button"
                disabled={isAccepting}
                onClick={() => handleAcceptCall(false)}
                className="flex flex-col items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 disabled:opacity-60 cursor-pointer"
              >
                <div className="w-14 h-14 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30 hover:scale-105 active:scale-95 transition-all">
                  <Phone className="w-6 h-6" />
                </div>
                Audio Only
              </button>
            )}

            <button
              type="button"
              disabled={isAccepting}
              onClick={() => handleAcceptCall(callSession.type === 'video')}
              className="flex flex-col items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 disabled:opacity-60 cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/30 hover:scale-105 active:scale-95 transition-all">
                {callSession.type === 'video' ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
              </div>
              {callSession.type === 'video' ? 'Accept Video' : 'Accept'}
            </button>
          </div>
        </div>
      ) : (
        /* 2. ONGOING / ACTIVE CALL STAGE */
        <div
          className={`w-full ${
            isFullscreen ? 'fixed inset-0 rounded-none h-screen' : 'max-w-3xl rounded-3xl h-[580px] max-h-[90vh]'
          } bg-gray-900 text-white overflow-hidden shadow-2xl border border-gray-800 flex flex-col relative transition-all duration-300`}
        >
          {/* Top Header Bar */}
          <div className="absolute top-0 left-0 right-0 p-4 bg-gradient-to-b from-black/80 via-black/45 to-transparent flex items-center justify-between z-20">
            <div className="flex items-center gap-3">
              <span
                className={`w-3 h-3 rounded-full ${
                  callStatus === 'connected'
                    ? 'bg-emerald-500 animate-pulse'
                    : callStatus === 'reconnecting'
                    ? 'bg-amber-400 animate-ping'
                    : 'bg-indigo-400 animate-pulse'
                }`}
              />
              <div>
                <p className="font-bold text-sm">{partnerName}</p>
                <div className="flex items-center gap-1.5 text-xs text-gray-300">
                  <Signal className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="tabular-nums">{statusLabel}</span>
                  <span>·</span>
                  <span className="capitalize">{callSession?.type || 'audio'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="p-2 rounded-xl bg-black/40 hover:bg-black/60 text-white transition-colors cursor-pointer"
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              >
                {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Main Visual Stage */}
          <div className="flex-1 relative flex items-center justify-center bg-gray-950 overflow-hidden">
            {callSession?.type === 'video' ? (
              <>
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${hasRemoteVideoTrack ? 'opacity-100' : 'opacity-0'}`}
                />
                {!hasRemoteVideoTrack && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8 space-y-4">
                    <img
                      src={
                        partnerPhoto ||
                        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(partnerName || 'user')}`
                      }
                      alt={partnerName || 'Partner'}
                      referrerPolicy="no-referrer"
                      className="w-28 h-28 rounded-full object-cover ring-4 ring-indigo-500/40 shadow-2xl"
                    />
                    <h4 className="text-xl font-bold">{partnerName}</h4>
                    <p className="text-xs text-indigo-300 font-semibold">{statusLabel}</p>
                  </div>
                )}
              </>
            ) : (
              /* Voice Call Stage */
              <div className="text-center p-8 space-y-4">
                <div className="relative inline-block">
                  <img
                    src={
                      partnerPhoto ||
                      `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(partnerName || 'user')}`
                    }
                    alt={partnerName || 'Partner'}
                    referrerPolicy="no-referrer"
                    className="w-28 h-28 rounded-full object-cover mx-auto ring-4 ring-indigo-500/40 shadow-2xl"
                  />
                  <span className="absolute bottom-1 right-1 p-2 rounded-full bg-indigo-600 text-white shadow-md">
                    <Phone className="w-4 h-4" />
                  </span>
                </div>

                <h4 className="text-xl font-bold">{partnerName}</h4>
                <p className="text-xs text-indigo-400 font-semibold">
                  {callStatus === 'connected'
                    ? 'HD Voice Connected'
                    : callStatus === 'reconnecting'
                    ? 'Reconnecting Audio...'
                    : callStatus === 'connecting'
                    ? 'Connecting Audio...'
                    : 'Ringing...'}
                </p>

                {/* Live audio waves animation */}
                <div className="flex items-center justify-center gap-1.5 pt-2">
                  <span className="w-1.5 h-6 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-10 bg-purple-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-14 bg-pink-500 rounded-full animate-bounce" />
                  <span className="w-1.5 h-10 bg-purple-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-6 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                </div>
              </div>
            )}

            {/* Picture-in-Picture Local Self View */}
            {callSession?.type === 'video' && (
              <div className="absolute bottom-24 right-4 w-36 sm:w-48 h-24 sm:h-32 bg-black rounded-2xl overflow-hidden border-2 border-white/20 shadow-xl z-20">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  } ${isVideoDisabled ? 'hidden' : ''}`}
                />
                {isVideoDisabled && (
                  <div className="w-full h-full flex flex-col items-center justify-center text-xs text-gray-400 bg-gray-900 p-2 text-center">
                    <VideoOff className="w-5 h-5 mb-1 opacity-60" />
                    <span>Camera Off</span>
                  </div>
                )}
              </div>
            )}

            {/* Autoplay Audio Unblock Banner (Android/iOS Safari safety net) */}
            {audioBlocked && (
              <button
                type="button"
                onClick={ensureRemoteAudioPlays}
                className="absolute inset-x-4 top-20 p-3 bg-emerald-600 hover:bg-emerald-700 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 z-30 shadow-lg cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>Tap to Enable Call Audio</span>
              </button>
            )}

            {/* Notice / Warning Banner */}
            {noticeMsg && !audioBlocked && (
              <div className="absolute inset-x-4 top-20 p-3 bg-indigo-950/95 border border-indigo-700 rounded-2xl text-xs text-indigo-100 flex items-center justify-between gap-2 z-30 shadow-lg">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{noticeMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNoticeMsg(null)}
                  className="text-xs font-semibold text-indigo-300 hover:text-white shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {/* Bottom Call Control Bar */}
          <div className="p-4 bg-gradient-to-t from-black via-black/90 to-transparent flex items-center justify-center gap-3 sm:gap-4 z-20">
            {/* Microphone Toggle */}
            <button
              type="button"
              onClick={toggleAudio}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                isAudioMuted ? 'bg-rose-600 text-white' : 'bg-gray-800 hover:bg-gray-700 text-white'
              }`}
              title={isAudioMuted ? 'Unmute Mic' : 'Mute Mic'}
              aria-label={isAudioMuted ? 'Unmute Mic' : 'Mute Mic'}
            >
              {isAudioMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {/* Video Camera Toggle */}
            {callSession?.type === 'video' && (
              <button
                type="button"
                onClick={toggleVideo}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isVideoDisabled ? 'bg-rose-600 text-white' : 'bg-gray-800 hover:bg-gray-700 text-white'
                }`}
                title={isVideoDisabled ? 'Turn On Camera' : 'Turn Off Camera'}
                aria-label={isVideoDisabled ? 'Turn On Camera' : 'Turn Off Camera'}
              >
                {isVideoDisabled ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>
            )}

            {/* Switch Front / Back Camera */}
            {callSession?.type === 'video' && (
              <button
                type="button"
                onClick={switchCamera}
                disabled={isSwitchingCamera || isVideoDisabled}
                className="w-12 h-12 rounded-full flex items-center justify-center bg-gray-800 hover:bg-gray-700 text-white transition-all disabled:opacity-40 cursor-pointer"
                title="Switch Camera"
                aria-label="Switch Camera"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            )}

            {/* Speaker Toggle */}
            <button
              type="button"
              onClick={toggleSpeaker}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                isSpeakerMuted ? 'bg-rose-600 text-white' : 'bg-gray-800 hover:bg-gray-700 text-white'
              }`}
              title={isSpeakerMuted ? 'Unmute Speaker' : 'Mute Speaker'}
              aria-label={isSpeakerMuted ? 'Unmute Speaker' : 'Mute Speaker'}
            >
              {isSpeakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>

            {/* End Call Button */}
            <button
              type="button"
              onClick={handleEndCall}
              className="w-14 h-14 rounded-full flex items-center justify-center bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/40 hover:scale-105 active:scale-95 transition-all cursor-pointer"
              title="End Call"
              aria-label="End Call"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
