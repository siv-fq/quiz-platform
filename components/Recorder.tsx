'use client';

import { useEffect, useRef, useState } from 'react';

type Props = {
  mode: 'video' | 'audio';
  onRecorded: (blob: Blob) => void;
  recordedBlob: Blob | null;
  maxSeconds?: number;
};

export default function Recorder({ mode, onRecorded, recordedBlob, maxSeconds = 240 }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playbackRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [permissionError, setPermissionError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function setup() {
      try {
        const constraints: MediaStreamConstraints =
          mode === 'video' ? { video: true, audio: true } : { audio: true };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (mode === 'video' && videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setReady(true);
      } catch (err) {
        setPermissionError(
          mode === 'video'
            ? 'Camera/microphone access was denied or is unavailable. Please allow access and reload this section.'
            : 'Microphone access was denied or is unavailable. Please allow access and reload this section.'
        );
      }
    }
    setup();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (recordedBlob && playbackRef.current) {
      playbackRef.current.srcObject = null as any;
      (playbackRef.current as HTMLMediaElement).src = URL.createObjectURL(recordedBlob);
    }
  }, [recordedBlob]);

  function startRecording() {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const recorder = new MediaRecorder(streamRef.current, {
      mimeType: mode === 'video' ? 'video/webm;codecs=vp8,opus' : 'audio/webm;codecs=opus'
    });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mode === 'video' ? 'video/webm' : 'audio/webm' });
      onRecorded(blob);
    };
    recorder.start();
    recorderRef.current = recorder;
    setIsRecording(true);
    setSeconds(0);
    timerRef.current = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= maxSeconds) {
          stopRecording();
        }
        return s + 1;
      });
    }, 1000);
  }

  function stopRecording() {
    recorderRef.current?.stop();
    setIsRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
  }

  function reRecord() {
    onRecorded(null as unknown as Blob); // parent treats null as "not recorded yet"
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  if (permissionError) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">{permissionError}</div>
    );
  }

  if (recordedBlob) {
    return (
      <div className="space-y-3">
        {mode === 'video' ? (
          <video ref={playbackRef as React.RefObject<HTMLVideoElement>} controls className="w-full rounded-lg bg-black" />
        ) : (
          <audio ref={playbackRef as React.RefObject<HTMLAudioElement>} controls className="w-full" />
        )}
        <button
          type="button"
          onClick={reRecord}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Re-record answer
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {mode === 'video' && (
        <video ref={videoRef} autoPlay muted playsInline className="w-full rounded-lg bg-black aspect-video" />
      )}
      {mode === 'audio' && (
        <div className="flex h-24 items-center justify-center rounded-lg bg-slate-100 text-slate-500 text-sm">
          {ready ? (isRecording ? 'Recording audio…' : 'Microphone ready') : 'Requesting microphone access…'}
        </div>
      )}
      <div className="flex items-center gap-3">
        {!isRecording ? (
          <button
            type="button"
            disabled={!ready}
            onClick={startRecording}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            ● Start Recording
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            ■ Stop ({mm}:{ss})
          </button>
        )}
        <span className="text-xs text-slate-500">Max {Math.floor(maxSeconds / 60)} min</span>
      </div>
    </div>
  );
}
