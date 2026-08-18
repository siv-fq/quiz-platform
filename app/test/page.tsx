'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { upload } from '@vercel/blob/client';
import Recorder from '@/components/Recorder';
import { MCQ_QUESTIONS, VIDEO_QUESTION, AUDIO_QUESTION } from '@/lib/questions';

const DURATION_MINUTES = Number(process.env.NEXT_PUBLIC_TEST_DURATION_MINUTES || 30);
const MAX_WARNINGS = 3;

type Step = 'loading' | 'blocked' | 'quiz' | 'video' | 'audio' | 'submitting' | 'done' | 'error';

export default function TestPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('loading');
  const [blockedMessage, setBlockedMessage] = useState('');
  const [token, setToken] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [deadline, setDeadline] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [remainingMs, setRemainingMs] = useState(0);

  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number | null>>({});
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);

  const [tabWarnings, setTabWarnings] = useState(0);
  const [warningBanner, setWarningBanner] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitStage, setSubmitStage] = useState('');
  const [finalScore, setFinalScore] = useState('');

  const submittingRef = useRef(false);
  const tabWarningsRef = useRef(0);

  // ---- Bootstrap purely from what the landing page stored client-side ----
  useEffect(() => {
    const t = sessionStorage.getItem('fq_test_token');
    const n = sessionStorage.getItem('fq_test_name');
    const e = sessionStorage.getItem('fq_test_email');
    const s = sessionStorage.getItem('fq_test_started_at');
    if (!t || !e || !s) {
      router.replace('/');
      return;
    }
    setToken(t);
    setName(n || '');
    setEmail(e);
    const started = Number(s);
    setStartedAt(started);
    setDeadline(started + DURATION_MINUTES * 60 * 1000);
    setStep('quiz');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doSubmit = useCallback(async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setStep('submitting');
    setSubmitError('');
    try {
      let videoUrl: string | undefined;
      let audioUrl: string | undefined;

      if (videoBlob) {
        setSubmitStage('Uploading video answer…');
        const result = await upload(`video-${token}.webm`, videoBlob, {
          access: 'public',
          handleUploadUrl: '/api/blob-upload'
        });
        videoUrl = result.url;
      }
      if (audioBlob) {
        setSubmitStage('Uploading audio answer…');
        const result = await upload(`audio-${token}.webm`, audioBlob, {
          access: 'public',
          handleUploadUrl: '/api/blob-upload'
        });
        audioUrl = result.url;
      }

      setSubmitStage('Finalizing your submission…');
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          name,
          email,
          startedAt,
          mcqAnswers,
          videoUrl,
          audioUrl,
          tabSwitchWarnings: tabWarningsRef.current
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Submission failed. Please try again.');
        setStep('error');
        submittingRef.current = false;
        return;
      }
      setFinalScore(data.scoreLine || '');
      setStep('done');
      sessionStorage.removeItem('fq_test_token');
    } catch (err) {
      setSubmitError('Network error while submitting. Please check your connection and try again.');
      setStep('error');
      submittingRef.current = false;
    }
  }, [token, name, email, startedAt, mcqAnswers, videoBlob, audioBlob]);

  // ---- Countdown timer ----
  useEffect(() => {
    if (!deadline || step === 'submitting' || step === 'done' || step === 'blocked') return;
    const id = setInterval(() => {
      const rem = deadline - Date.now();
      setRemainingMs(rem);
      if (rem <= 0) {
        clearInterval(id);
        doSubmit();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [deadline, step, doSubmit]);

  // ---- Proctoring: tab visibility (fully client-side — no server round trip needed) ----
  useEffect(() => {
    if (step === 'loading' || step === 'blocked' || step === 'done') return;
    function handleVisibility() {
      if (document.hidden) {
        tabWarningsRef.current += 1;
        setTabWarnings(tabWarningsRef.current);
        if (tabWarningsRef.current >= MAX_WARNINGS) {
          setBlockedMessage(
            'You switched away from the test tab too many times. Your attempt has been disqualified as per the notice shown before starting.'
          );
          setStep('blocked');
        } else {
          setWarningBanner(
            `Warning ${tabWarningsRef.current}/${MAX_WARNINGS}: leaving this tab is being logged and may disqualify your attempt.`
          );
        }
      }
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [step]);

  // ---- Warn before closing/refreshing while in progress ----
  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent) {
      if (step !== 'loading' && step !== 'blocked' && step !== 'done') {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [step]);

  function setAnswer(qId: string, idx: number) {
    setMcqAnswers((prev) => ({ ...prev, [qId]: idx }));
  }

  const timeLabel = (() => {
    const total = Math.max(0, Math.floor(remainingMs / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  })();
  const lowTime = remainingMs > 0 && remainingMs < 5 * 60 * 1000;

  if (step === 'loading') {
    return <CenteredMessage title="Loading your test…" />;
  }
  if (step === 'blocked') {
    return <CenteredMessage title="Unable to continue" body={blockedMessage} tone="error" />;
  }
  if (step === 'submitting') {
    return (
      <CenteredMessage
        title="Submitting your assessment…"
        body={`${submitStage || 'Please wait…'} Please don't close this tab — this may take a moment while we upload your video and audio answers.`}
      />
    );
  }
  if (step === 'done') {
    return (
      <CenteredMessage
        title="Thank you — you're all done!"
        body={`Your assessment has been submitted successfully.${finalScore ? ` MCQ score: ${finalScore}.` : ''} Our team will review your submission and get back to you.`}
        tone="success"
      />
    );
  }
  if (step === 'error') {
    return (
      <CenteredMessage title="Submission failed" body={submitError} tone="error">
        <button
          onClick={doSubmit}
          className="mt-4 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
        >
          Retry submission
        </button>
      </CenteredMessage>
    );
  }

  return (
    <div className="min-h-screen no-select">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">FinalQuadrant Assessment</p>
            <p className="text-xs text-slate-500">{name}</p>
          </div>
          <div className={`rounded-full px-3 py-1 text-sm font-mono font-semibold ${lowTime ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}>
            ⏱ {timeLabel}
          </div>
        </div>
        <StepTracker step={step} />
      </header>

      {warningBanner && (
        <div className="mx-auto mt-3 max-w-3xl rounded-lg bg-amber-50 border border-amber-300 px-4 py-2 text-sm text-amber-800">
          {warningBanner}
        </div>
      )}

      <main className="mx-auto max-w-3xl px-6 py-8">
        {step === 'quiz' && (
          <QuizSection
            answers={mcqAnswers}
            setAnswer={setAnswer}
            onNext={() => setStep('video')}
          />
        )}

        {step === 'video' && (
          <QuestionCard
            title="Section B · Technical Question (video answer)"
            prompt={VIDEO_QUESTION.prompt}
            helper={VIDEO_QUESTION.helper}
          >
            <Recorder mode="video" recordedBlob={videoBlob} onRecorded={setVideoBlob} maxSeconds={300} />
            <NavButtons
              onBack={() => setStep('quiz')}
              onNext={() => setStep('audio')}
              nextDisabled={!videoBlob}
              nextLabel="Next: Audio question"
            />
          </QuestionCard>
        )}

        {step === 'audio' && (
          <QuestionCard
            title="Section C · Audio Question"
            prompt={AUDIO_QUESTION.prompt}
            helper={AUDIO_QUESTION.helper}
          >
            <Recorder mode="audio" recordedBlob={audioBlob} onRecorded={setAudioBlob} maxSeconds={180} />
            <NavButtons
              onBack={() => setStep('video')}
              onNext={doSubmit}
              nextDisabled={!audioBlob}
              nextLabel="Submit Assessment"
              nextVariant="submit"
            />
          </QuestionCard>
        )}
      </main>
    </div>
  );
}

function StepTracker({ step }: { step: Step }) {
  const items: { key: Step; label: string }[] = [
    { key: 'quiz', label: '1. Quiz' },
    { key: 'video', label: '2. Video' },
    { key: 'audio', label: '3. Audio' }
  ];
  const order: Step[] = ['quiz', 'video', 'audio'];
  const currentIdx = order.indexOf(step);
  return (
    <div className="mx-auto flex max-w-3xl gap-2 px-6 pb-3">
      {items.map((it, idx) => {
        const active = idx === currentIdx;
        const done = idx < currentIdx;
        return (
          <div
            key={it.key}
            className={`flex-1 rounded-full h-1.5 ${done ? 'bg-brand-500' : active ? 'bg-brand-300' : 'bg-slate-200'}`}
            title={it.label}
          />
        );
      })}
    </div>
  );
}

function QuizSection({
  answers,
  setAnswer,
  onNext
}: {
  answers: Record<string, number | null>;
  setAnswer: (qId: string, idx: number) => void;
  onNext: () => void;
}) {
  const answeredCount = Object.keys(answers).length;
  return (
    <div>
      <h2 className="text-lg font-bold text-slate-900">Section A · Multiple Choice</h2>
      <p className="mt-1 text-sm text-slate-600">
        {answeredCount} / {MCQ_QUESTIONS.length} answered. You can leave a question blank and move on.
      </p>
      <div className="mt-6 space-y-6">
        {MCQ_QUESTIONS.map((q, idx) => (
          <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="font-medium text-slate-900">
              {idx + 1}. {q.prompt}
            </p>
            <div className="mt-3 space-y-2">
              {q.options.map((opt, oIdx) => {
                const checked = answers[q.id] === oIdx;
                return (
                  <label
                    key={oIdx}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                      checked ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      checked={checked}
                      onChange={() => setAnswer(q.id, oIdx)}
                      className="h-4 w-4 text-brand-600 focus:ring-brand-500"
                    />
                    {opt}
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex justify-end">
        <button
          onClick={onNext}
          className="rounded-lg bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
        >
          Next: Technical video question →
        </button>
      </div>
    </div>
  );
}

function QuestionCard({
  title,
  prompt,
  helper,
  children
}: {
  title: string;
  prompt: string;
  helper?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="font-medium text-slate-900">{prompt}</p>
        {helper && <p className="mt-1 text-xs text-slate-500">{helper}</p>}
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function NavButtons({
  onBack,
  onNext,
  nextDisabled,
  nextLabel,
  nextVariant
}: {
  onBack: () => void;
  onNext: () => void;
  nextDisabled?: boolean;
  nextLabel: string;
  nextVariant?: 'submit';
}) {
  return (
    <div className="mt-6 flex items-center justify-between">
      <button onClick={onBack} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
        ← Back
      </button>
      <button
        onClick={onNext}
        disabled={nextDisabled}
        className={`rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
          nextVariant === 'submit' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-brand-500 hover:bg-brand-600'
        }`}
      >
        {nextLabel}
      </button>
    </div>
  );
}

function CenteredMessage({
  title,
  body,
  tone,
  children
}: {
  title: string;
  body?: string;
  tone?: 'error' | 'success';
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1
          className={`text-xl font-bold ${
            tone === 'error' ? 'text-red-700' : tone === 'success' ? 'text-emerald-700' : 'text-slate-900'
          }`}
        >
          {title}
        </h1>
        {body && <p className="mt-2 text-sm text-slate-600">{body}</p>}
        {children}
      </div>
    </div>
  );
}
