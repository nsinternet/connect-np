// Robust media utilities for WebRTC Calling & Audio/Video Messaging
// Provides real hardware access with clean mobile constraints and leak-free synthetic fallbacks

export interface MediaAcquisitionResult {
  stream: MediaStream;
  isSynthetic: boolean;
  hasVideo: boolean;
  hasAudio: boolean;
  warning?: string;
}

const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

/**
 * Creates a leak-free silent synthetic MediaStream (with optional canvas video)
 * so WebRTC handshakes still complete in headless/sandboxed environments without hardware.
 */
export function createSyntheticMediaStream(type: 'audio' | 'video', label = 'CONNECT NEPAL'): MediaStream {
  const stream = new MediaStream();

  // 1. Silent synthetic audio track (no audible hum/buzz!) that cleans up its AudioContext on stop
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.00001, audioCtx.currentTime); // practically silent

      osc.connect(gain);
      gain.connect(dest);
      osc.start();

      dest.stream.getAudioTracks().forEach((track) => {
        const origStop = track.stop.bind(track);
        track.stop = () => {
          try {
            osc.stop();
          } catch {
            // ignore
          }
          audioCtx.close().catch(() => {});
          origStop();
        };
        stream.addTrack(track);
      });
    }
  } catch (e) {
    console.warn('Could not initialize synthetic audio track:', e);
  }

  // 2. Synthetic video track via Canvas (stops its RAF loop when track.stop() is called!)
  if (type === 'video') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');

      let frame = 0;
      let stopped = false;
      let rafId = 0;

      const render = () => {
        if (stopped || !ctx) return;
        frame++;
        const grad = ctx.createLinearGradient(0, 0, 640, 360);
        grad.addColorStop(0, '#1e1b4b');
        grad.addColorStop(0.5, '#4338ca');
        grad.addColorStop(1, '#6b21a8');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 640, 360);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 3;
        for (let i = 1; i <= 3; i++) {
          const radius = (frame * 1.4 + i * 40) % 150;
          ctx.beginPath();
          ctx.arc(320, 180, radius, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(320, 180, 48, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#4f46e5';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CN', 320, 187);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, 320, 260);

        ctx.font = '12px sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.fillText('Camera Unavailable', 320, 285);

        rafId = requestAnimationFrame(render);
      };
      render();

      const captureFn = (canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream;
      const canvasStream = captureFn ? captureFn.call(canvas, 15) : null;
      if (canvasStream) {
        canvasStream.getVideoTracks().forEach((track) => {
          const origStop = track.stop.bind(track);
          track.stop = () => {
            stopped = true;
            if (rafId) cancelAnimationFrame(rafId);
            origStop();
          };
          stream.addTrack(track);
        });
      } else {
        stopped = true;
        if (rafId) cancelAnimationFrame(rafId);
      }
    } catch (e) {
      console.warn('Could not initialize synthetic video track:', e);
    }
  }

  return stream;
}

/**
 * Acquire camera/microphone with graceful multi-tier fallbacks optimized for Desktop & Android Chrome:
 * 1. Requested HD video + noise-cancelled audio
 * 2. Relaxed basic video + audio (fixes OverconstrainedError on older Android cameras)
 * 3. Hardware audio only + optional virtual video
 * 4. Silent synthetic fallback (if hardware mic is blocked or missing)
 */
export async function getCallMediaStream(
  type: 'audio' | 'video',
  userName = 'Caller'
): Promise<MediaAcquisitionResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const synthetic = createSyntheticMediaStream(type, userName);
    return {
      stream: synthetic,
      isSynthetic: true,
      hasVideo: type === 'video',
      hasAudio: true,
      warning: 'Camera/microphone requires a secure HTTPS connection. Using fallback stream.',
    };
  }

  if (type === 'video') {
    // Tier 1: Ideal front-facing HD video + enhanced voice audio
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      return {
        stream,
        isSynthetic: false,
        hasVideo: stream.getVideoTracks().length > 0,
        hasAudio: stream.getAudioTracks().length > 0,
      };
    } catch (hdErr) {
      console.warn('HD video constraints failed, retrying with basic video constraints:', hdErr);
      // Tier 1b: Relaxed constraints for mobile/older webcams
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: true,
        });
        return {
          stream,
          isSynthetic: false,
          hasVideo: stream.getVideoTracks().length > 0,
          hasAudio: stream.getAudioTracks().length > 0,
        };
      } catch (videoErr) {
        console.warn('Video hardware unavailable, falling back to audio-only hardware:', videoErr);
        // Tier 2: Audio hardware only
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({
            audio: AUDIO_CONSTRAINTS,
          });
          return {
            stream: audioStream,
            isSynthetic: false,
            hasVideo: false,
            hasAudio: true,
            warning: 'Camera unavailable or permission denied. Connected with voice audio.',
          };
        } catch (audioErr) {
          console.warn('Audio hardware unavailable, using silent fallback stream:', audioErr);
        }
      }
    }
  } else {
    // Audio-only call
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
      });
      return {
        stream,
        isSynthetic: false,
        hasVideo: false,
        hasAudio: true,
      };
    } catch (audioErr) {
      console.warn('Audio constraints failed, retrying basic audio:', audioErr);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        return {
          stream,
          isSynthetic: false,
          hasVideo: false,
          hasAudio: true,
        };
      } catch (fallbackAudioErr) {
        console.warn('Microphone unavailable or blocked:', fallbackAudioErr);
      }
    }
  }

  // Tier 3: Silent fallback stream so signaling still connects cleanly
  const fallbackStream = createSyntheticMediaStream(type, userName);
  return {
    stream: fallbackStream,
    isSynthetic: true,
    hasVideo: type === 'video',
    hasAudio: true,
    warning: 'Please allow microphone/camera permission in your browser settings for live voice & video.',
  };
}

/**
 * Generate a synthetic audio Blob for voice notes when no hardware mic is connected
 */
export async function generateSyntheticAudioBlob(durationSeconds = 3): Promise<Blob> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return new Blob(['RIFF....WAVEfmt '], { type: 'audio/webm' });
  }

  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();
  const mediaRecorder = new MediaRecorder(dest.stream);
  const chunks: Blob[] = [];

  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise((resolve) => {
    mediaRecorder.onstop = () => {
      audioCtx.close().catch(() => {});
      resolve(new Blob(chunks, { type: 'audio/webm' }));
    };

    mediaRecorder.start();

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(659.25, now + durationSeconds * 0.5);
    osc.frequency.exponentialRampToValueAtTime(523.25, now + durationSeconds);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + durationSeconds);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + durationSeconds);

    setTimeout(() => {
      mediaRecorder.stop();
    }, durationSeconds * 1000);
  });
}
