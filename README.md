# FinalQuadrant — Proctored Hiring Assessment (Vercel-ready)

A self-contained Next.js app for the "Junior Full Stack Developer" assessment:
10 MCQs + 1 video-answer technical question + 1 audio-answer question, a 30-minute
timer, basic tab-switch proctoring, an invited-candidates-only email gate, and a
single email (PDF + video + audio attached) sent via Resend, with an optional
Slack notification/thread. Built specifically to run on **Vercel**.

## 1. Install & run locally

```bash
cd hiring-test-app
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev
```

Open http://localhost:3000. (Blob uploads also work locally once
`BLOB_READ_WRITE_TOKEN` is set — see below.)

## 2. Environment variables (`.env.local`, and the same in Vercel's dashboard)

| Variable | Required | What it's for |
|---|---|---|
| `RESEND_API_KEY` | Yes (for email) | Free at resend.com. Without it, email sending is skipped and logged, the app won't crash. |
| `RESULTS_TO_EMAIL` | Yes (for email) | Your hiring inbox. Comma-separate for multiple recipients. |
| `RESULTS_FROM_EMAIL` | No | Defaults to `onboarding@resend.dev` (fine for testing; use a verified domain for production). |
| `SLACK_WEBHOOK_URL` | No | Posts a text-only summary (candidate, email, score). A webhook **cannot** attach files. |
| `SLACK_BOT_TOKEN` + `SLACK_CHANNEL_ID` | No | Posts a message **and** uploads the PDF/video/audio as threaded replies — one Slack thread per submission. Needs a Slack app with `chat:write` and `files:write` scopes, invited to the channel. |
| `BLOB_READ_WRITE_TOKEN` | **Yes** | Powers direct browser→storage uploads for video/audio (see section 4). Auto-set by Vercel once you connect a Blob store — see below. |
| `NEXT_PUBLIC_TEST_DURATION_MINUTES` | No | Defaults to 30. |
| `ALLOWED_EMAILS` | No | Comma-separated emails, added on top of `lib/allowed-emails.ts` (see section 3). Handy for adding a late invite without touching code. |

## 3. Who can take the test — the allowed-email list

There's no database of candidates. Instead, `lib/allowed-emails.ts` exports a plain
array — put every invited candidate's email in there before you deploy:

```ts
export const ALLOWED_EMAILS: string[] = [
  'jane@example.com',
  'john@example.com',
];
```

`/api/session` checks every start-attempt against this list (plus the optional
`ALLOWED_EMAILS` env var) and rejects anyone not on it, before the test loads.

## 4. Duplicate-attempt prevention — and why it's client-side now

Per your call: instead of a server-side store, the app marks an email as
"attempted" in the candidate's **browser localStorage** the moment they click
Start. If the same browser tries to start again with that email, it's blocked
immediately with a message.

**What this does and doesn't catch:** it stops someone from refreshing/reopening
the same browser and starting over. It will **not** catch someone using a
different browser, a different device, or incognito mode/clearing storage — you
said that's fine and you'll de-duplicate those manually from the emailed
submissions, so no server component was built for it. If you ever want that
closed properly, the fix is a tiny KV lookup (Vercel KV or Upstash Redis, one
free-tier env var) in `/api/session` — everything else in the app stays the same.

The same applies to the 3-strikes tab-switch proctoring: it's tracked in the
browser only now (no server round-trip), so it's a deterrent, not a hard lock —
a technically savvy candidate could bypass it via devtools. Good enough as a
first filter, not exam-grade lockdown software.

## 5. Why Vercel Blob, and the 4.5MB limit

**Vercel Functions hard-cap the request body at 4.5MB, and this cannot be
raised** — it's an infrastructure limit, not a setting. A minute of webcam video
blows past that instantly, so sending the recording straight to an API route
(what a naive implementation would do) will fail in production on Vercel with a
`413 FUNCTION_PAYLOAD_TOO_LARGE` error, even though it might seem to work fine
in local dev.

So this app uploads video/audio **directly from the browser to Vercel Blob
storage** (bypassing the Next.js server entirely for the big payload), via
`/api/blob-upload`, which only issues a short-lived upload token — it never
touches the actual file bytes. Once the recording finishes uploading, the
browser sends `/api/submit` a small JSON payload (quiz answers + the two Blob
URLs), and *that* route fetches the files server-side, builds the PDF, and
emails/Slacks everything as one bundle. Outbound server-side fetches aren't
subject to the 4.5MB limit — only the incoming request to a Function is — so
this sidesteps the wall completely.

**Setup on Vercel:** open your project → Storage tab → "Create Database" →
Blob → connect it to this project. Vercel then automatically injects
`BLOB_READ_WRITE_TOKEN` into your deployment; you don't need to copy/paste it
yourself in production (only for local dev, from the same dashboard page).

Submitted files are deleted from Blob storage right after they're
emailed/Slacked, so nothing lingers in storage.

## 6. Editing the questions

Everything the candidate sees comes from `lib/questions.ts` — edit
`MCQ_QUESTIONS`, `VIDEO_QUESTION`, and `AUDIO_QUESTION` there. The PDF and
email/Slack summaries automatically reflect whatever's in that file.

## 7. Attachment size note

Resend's total request size limit is roughly 40MB. A PDF + a few minutes of
webcam video + a short audio clip usually fits comfortably. If you raise the
recording time limits in `app/test/page.tsx` (`maxSeconds` props) a lot, you may
exceed that — in which case switch the email step to send a Blob **link**
instead of an attachment (the file is already sitting in Blob storage at that
point, so this is a small change to `lib/email.ts`).

## 8. Deployment checklist

1. Push this repo to GitHub and import it into Vercel.
2. In Vercel → Storage, create a Blob store and connect it to the project.
3. In Vercel → Settings → Environment Variables, add `RESEND_API_KEY`,
   `RESULTS_TO_EMAIL`, `RESULTS_FROM_EMAIL`, and (optionally) the Slack
   variables and `NEXT_PUBLIC_TEST_DURATION_MINUTES`.
4. Add your candidates to `lib/allowed-emails.ts` and push.
5. Deploy, then do one full end-to-end test run yourself (quiz → video → audio →
   submit) before sending invites, to confirm the email/Slack delivery is wired
   up correctly in your account.

## 9. What I could not verify in this environment

This project was generated without network access, so `npm install` / `npm run
build` were not run here — please run them locally/on Vercel before relying on
this in production. In particular, double-check the `@vercel/blob` client
`upload()` call in `app/test/page.tsx` and the `handleUpload` server callback in
`app/api/blob-upload/route.ts` against the current `@vercel/blob` docs when you
install it, in case the API has shifted since this was written — the pattern
used here (client-direct-upload with a token-issuing route) is Vercel's
documented approach for exactly this large-file-on-serverless problem.
