import React, { useState, useEffect, useRef } from 'react';
import {
  Phone,
  Video,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Plus,
  Search,
  Mic,
  Camera,
  CheckCircle2,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeToCallHistory } from '../../services/callService';
import { listAvailableUsers, searchUsers } from '../../services/userService';
import { getCallMediaStream } from '../../utils/media';
import { CallSession, UserProfile } from '../../types';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';

interface CallsViewProps {
  onStartCall: (targetUser: UserProfile, type: 'audio' | 'video') => void;
}

export const CallsView: React.FC<CallsViewProps> = ({ onStartCall }) => {
  const { currentUser, userProfile } = useAuth();
  const [callHistory, setCallHistory] = useState<CallSession[]>([]);
  const [showNewCallModal, setShowNewCallModal] = useState(false);
  const [searchContact, setSearchContact] = useState('');
  const [contacts, setContacts] = useState<UserProfile[]>([]);

  // Pre-call Audio & Video Device Test Studio state
  const [showDeviceTest, setShowDeviceTest] = useState(false);
  const [testingDevices, setTestingDevices] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<{ mic: boolean; camera: boolean } | null>(null);

  const testVideoRef = useRef<HTMLVideoElement | null>(null);
  const testStreamRef = useRef<MediaStream | null>(null);
  const testAudioCtxRef = useRef<AudioContext | null>(null);
  const testRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = subscribeToCallHistory(currentUser.uid, (data) => {
      setCallHistory(data);
    });
    return () => unsubscribe();
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    const loader = searchContact.trim()
      ? searchUsers(searchContact.trim(), 30)
      : listAvailableUsers(40);
    loader.then((users) => {
      if (!active) return;
      setContacts(users.filter((u) => u.uid !== currentUser?.uid));
    });
    return () => {
      active = false;
    };
  }, [searchContact, currentUser]);

  const stopDeviceTest = () => {
    if (testRafRef.current) {
      cancelAnimationFrame(testRafRef.current);
      testRafRef.current = null;
    }
    if (testStreamRef.current) {
      testStreamRef.current.getTracks().forEach((t) => t.stop());
      testStreamRef.current = null;
    }
    if (testAudioCtxRef.current) {
      testAudioCtxRef.current.close().catch(() => {});
      testAudioCtxRef.current = null;
    }
    if (testVideoRef.current) {
      testVideoRef.current.srcObject = null;
    }
    setMicLevel(0);
    setTestingDevices(false);
  };

  // Cleanup test devices on unmount
  useEffect(() => {
    return () => stopDeviceTest();
  }, []);

  const startDeviceTest = async () => {
    stopDeviceTest();
    setShowDeviceTest(true);
    setTestingDevices(true);
    setTestNotice(null);

    try {
      const result = await getCallMediaStream('video', userProfile?.fullName || 'CONNECT NEPAL');
      testStreamRef.current = result.stream;
      setDeviceStatus({ mic: result.hasAudio, camera: result.hasVideo });
      if (result.warning) {
        setTestNotice(result.warning);
      }

      if (testVideoRef.current) {
        testVideoRef.current.srcObject = result.stream;
        testVideoRef.current.play().catch(() => {});
      }

      // Live microphone volume meter
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx && result.stream.getAudioTracks().length > 0) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(result.stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        testAudioCtxRef.current = ctx;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const normalized = (dataArray[i] - 128) / 128;
            sum += normalized * normalized;
          }
          const rms = Math.sqrt(sum / dataArray.length);
          setMicLevel(Math.min(100, Math.round(rms * 350)));
          testRafRef.current = requestAnimationFrame(updateMeter);
        };
        testRafRef.current = requestAnimationFrame(updateMeter);
      }
    } catch (err: any) {
      setTestNotice(err?.message || 'Unable to access camera or microphone.');
    } finally {
      setTestingDevices(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-6 px-4 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">Calls</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Real-time HD WebRTC Audio & Video Calling
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (showDeviceTest) {
                stopDeviceTest();
                setShowDeviceTest(false);
              } else {
                startDeviceTest();
              }
            }}
            className="px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4 text-indigo-500" />
            <span>{showDeviceTest ? 'Close Test' : 'Test Audio & Video'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNewCallModal(true)}
            className="px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-500/25 flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Call</span>
          </button>
        </div>
      </div>

      {/* Pre-Call Audio & Video Hardware Test Card */}
      {showDeviceTest && (
        <div className="bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-900/60 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-gray-900 dark:text-white">
                Audio & Video Setup Check
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Verify your camera preview and microphone level before placing a call
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                stopDeviceTest();
                setShowDeviceTest(false);
              }}
              className="p-1.5 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
              aria-label="Close device test"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="aspect-video rounded-2xl bg-gray-950 overflow-hidden relative border border-gray-800">
              <video
                ref={testVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover -scale-x-100"
              />
              {testingDevices && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs text-white font-semibold">
                  Initializing Camera & Mic...
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                  <Mic className="w-4 h-4 text-indigo-500" />
                  Microphone Input
                </span>
                <span className="font-semibold text-emerald-500 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {deviceStatus?.mic ? 'Ready' : 'Checking...'}
                </span>
              </div>
              <div className="h-2.5 w-full bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-indigo-500 to-purple-500 transition-all duration-75"
                  style={{ width: `${Math.max(8, micLevel)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-purple-500" />
                  Camera Stream
                </span>
                <span className="font-semibold text-emerald-500 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {deviceStatus?.camera ? 'Active' : 'Checking...'}
                </span>
              </div>

              {testNotice && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                  <span>{testNotice}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Call History Card */}
      <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
          <h3 className="font-bold text-sm text-gray-900 dark:text-white">Recent Calls</h3>
          <span className="text-xs text-gray-400 font-medium">{callHistory.length} Total</span>
        </div>

        <div className="divide-y divide-gray-100 dark:divide-gray-800/60">
          {callHistory.length > 0 ? (
            callHistory.map((call) => {
              const isOutgoing = call.callerId === currentUser?.uid;
              const contactName = isOutgoing ? call.receiverName : call.callerName;
              const contactPhoto = isOutgoing ? call.receiverPhotoURL : call.callerPhotoURL;
              const isMissed = call.status === 'missed' || call.status === 'rejected';

              return (
                <div
                  key={call.id}
                  className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <img
                      src={
                        contactPhoto ||
                        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(contactName)}`
                      }
                      alt={contactName}
                      className="w-11 h-11 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
                    />
                    <div>
                      <h4
                        className={`font-bold text-sm leading-tight ${
                          isMissed && !isOutgoing ? 'text-rose-500' : 'text-gray-900 dark:text-white'
                        }`}
                      >
                        {contactName}
                      </h4>
                      <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-1">
                        {isOutgoing ? (
                          <PhoneOutgoing className="w-3.5 h-3.5 text-indigo-500" />
                        ) : isMissed ? (
                          <PhoneMissed className="w-3.5 h-3.5 text-rose-500" />
                        ) : (
                          <PhoneIncoming className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                        <span>{call.type === 'video' ? 'Video call' : 'Voice call'}</span>
                        <span>•</span>
                        <span>
                          {new Date(call.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                        {typeof call.duration === 'number' && call.duration > 0 && (
                          <>
                            <span>•</span>
                            <span>{Math.floor(call.duration / 60)}m {call.duration % 60}s</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Redial Buttons */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onStartCall(
                          {
                            uid: isOutgoing ? call.receiverId : call.callerId,
                            fullName: contactName,
                            username: contactName.toLowerCase().replace(/\s+/g, ''),
                            email: '',
                            photoURL: contactPhoto,
                            createdAt: '',
                          },
                          'audio'
                        )
                      }
                      className="p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-indigo-600 transition-colors cursor-pointer"
                      title="Audio Call"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onStartCall(
                          {
                            uid: isOutgoing ? call.receiverId : call.callerId,
                            fullName: contactName,
                            username: contactName.toLowerCase().replace(/\s+/g, ''),
                            email: '',
                            photoURL: contactPhoto,
                            createdAt: '',
                          },
                          'video'
                        )
                      }
                      className="p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-indigo-600 transition-colors cursor-pointer"
                      title="Video Call"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-10 text-center text-sm text-gray-400">
              No recent calls. Click &ldquo;New Call&rdquo; to start an HD audio or video call!
            </div>
          )}
        </div>
      </div>

      {/* New Call Contact Picker Modal */}
      {showNewCallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-gray-800 rounded-3xl p-6 shadow-2xl border border-gray-100 dark:border-gray-700">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-700">
              <h3 className="font-bold text-base text-gray-900 dark:text-white">Start a New Call</h3>
              <button
                type="button"
                onClick={() => setShowNewCallModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="mt-4">
              <div className="relative mb-3">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search contact to call..."
                  value={searchContact}
                  onChange={(e) => setSearchContact(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-2xl text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700 rounded-2xl border border-gray-100 dark:border-gray-700">
                {contacts.length > 0 ? (
                  contacts.map((contact) => (
                    <div
                      key={contact.uid}
                      className="p-3 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-700/40"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <img
                            src={
                              contact.photoURL ||
                              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(contact.username)}`
                            }
                            alt=""
                            className="w-9 h-9 rounded-full object-cover"
                          />
                          <span
                            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-gray-800 ${
                              contact.status === 'online' ? 'bg-emerald-500' : 'bg-gray-400'
                            }`}
                          />
                        </div>
                        <div>
                          <div className="flex items-center gap-1">
                            <p className="text-xs font-bold text-gray-900 dark:text-white">
                              {contact.fullName}
                            </p>
                            {contact.isVerified && <PurpleTickBadge size="xs" />}
                          </div>
                          <p className="text-[11px] text-gray-400">@{contact.username}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onStartCall(contact, 'audio');
                            setShowNewCallModal(false);
                          }}
                          className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
                          title="Voice Call"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onStartCall(contact, 'video');
                            setShowNewCallModal(false);
                          }}
                          className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 hover:bg-purple-600 hover:text-white transition-colors cursor-pointer"
                          title="Video Call"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center text-xs text-gray-400">
                    No matching contacts found.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
