'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

function attemptedKey(email: string) {
  return `fq_attempted:${email.trim().toLowerCase()}`;
}

export default function LandingPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleStart(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim() || !email.trim()) {
      setError('Please enter your name and email.');
      return;
    }
    if (!agreed) {
      setError('Please confirm you understand the rules before starting.');
      return;
    }

    // Client-side one-attempt check for THIS browser. Not bypass-proof (a different
    // browser/incognito window won't be caught) — that's an accepted tradeoff so the
    // app can run with no server-side storage. See README.
    if (typeof window !== 'undefined' && localStorage.getItem(attemptedKey(email))) {
      setError('This email has already attempted the test in this browser. Only one attempt is allowed — if this is unexpected, contact us.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to start the test.');
        setLoading(false);
        return;
      }

      // Mark this email as attempted in this browser right away — even if the
      // candidate abandons the test, restarting here is now blocked.
      localStorage.setItem(attemptedKey(email), String(Date.now()));

      sessionStorage.setItem('fq_test_token', data.token);
      sessionStorage.setItem('fq_test_started_at', String(data.startedAt));
      sessionStorage.setItem('fq_test_name', name.trim());
      sessionStorage.setItem('fq_test_email', email.trim());
      router.push('/test');
    } catch (err) {
      setError('Network error — please check your connection and try again.');
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-600">FinalQuadrant</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Junior Full Stack Developer — Assessment</h1>
        <p className="mt-2 text-sm text-slate-600">
          React.js, Next.js &amp; TypeScript role. This assessment takes about 30 minutes and includes a short
          multiple-choice section plus a video and an audio answer.
        </p>

        <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200 p-4">
          <h2 className="text-sm font-semibold text-amber-900">Before you begin — please read</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-amber-900">
            <li>Only the email address you were invited with can start this test.</li>
            <li>You get <strong>one attempt only</strong>. Please be fully prepared before you click Start — a duplicate attempt will be treated as disqualifying.</li>
            <li>You'll need <strong>camera and microphone access</strong> for the video/audio questions. Test them beforehand.</li>
            <li>The test is <strong>timed at 30 minutes</strong> and auto-submits when time runs out.</li>
            <li>Please stay on this tab for the whole test. Switching tabs or windows repeatedly is logged and may disqualify your attempt.</li>
            <li>Make sure you're in a quiet, well-lit place with a stable internet connection before starting.</li>
            <li>Once submitted, your answers cannot be changed or resubmitted.</li>
          </ul>
        </div>

        <form onSubmit={handleStart} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Full name</label>
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Doe"
              autoComplete="name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Email address</label>
            <input
              type="email"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane@example.com"
              autoComplete="email"
            />
            <p className="mt-1 text-xs text-slate-500">Use the exact email address you were invited with.</p>
          </div>

          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>
              I understand this test can only be taken once, and that I should be fully prepared
              (camera, mic, quiet space) before I click Start.
            </span>
          </label>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Starting…' : 'Start Test'}
          </button>
        </form>
      </div>
    </main>
  );
}
