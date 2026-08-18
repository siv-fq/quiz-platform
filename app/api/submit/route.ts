import { NextRequest, NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { buildResultPdf } from "@/lib/pdf";
import { sendResultEmail } from "@/lib/email";
import { notifySlack } from "@/lib/slack";
import { MCQ_QUESTIONS } from "@/lib/questions";

export const runtime = "nodejs";
export const maxDuration = 60; // this route fetches two media files + calls Resend/Slack — give it room

// This route receives a small JSON payload only (quiz answers + the Vercel Blob URLs for the
// video/audio, which the browser already uploaded directly to Blob storage). It then fetches
// those two files server-side, builds the PDF, and sends everything as one email / Slack thread.
// Fetching a URL server-side is NOT subject to Vercel's 4.5MB *incoming request* limit — that
// limit only applies to the body of the request hitting this function, which here is tiny.
export async function POST(req: NextRequest) {
  const payload = await req.json().catch(() => null);
  if (!payload) {
    return NextResponse.json(
      { error: "Invalid submission payload." },
      { status: 400 },
    );
  }

  const {
    name,
    email,
    startedAt,
    mcqAnswers,
    videoUrl,
    audioUrl,
    tabSwitchWarnings,
  } = payload as {
    name: string;
    email: string;
    startedAt: number;
    mcqAnswers: Record<string, number | null>;
    videoUrl?: string;
    audioUrl?: string;
    tabSwitchWarnings: number;
  };

  if (!name || !email) {
    return NextResponse.json(
      { error: "Missing candidate name/email." },
      { status: 400 },
    );
  }

  const submittedAt = Date.now();
  const pdfBytes = await buildResultPdf({
    name,
    email,
    startedAt: startedAt || submittedAt,
    submittedAt,
    mcqAnswers: mcqAnswers || {},
    tabSwitchWarnings: tabSwitchWarnings || 0,
  });

  const attachments: {
    filename: string;
    content: Buffer;
    contentType?: string;
  }[] = [
    {
      filename: "assessment-summary.pdf",
      content: Buffer.from(pdfBytes),
      contentType: "application/pdf",
    },
  ];

  const blobUrlsToClean: string[] = [];

  if (videoUrl) {
    const videoBuf = await fetchAsBuffer(videoUrl);
    if (videoBuf) {
      attachments.push({
        filename: "technical-answer-video.webm",
        content: videoBuf,
        contentType: "video/webm",
      });
      blobUrlsToClean.push(videoUrl);
    }
  }
  if (audioUrl) {
    const audioBuf = await fetchAsBuffer(audioUrl);
    if (audioBuf) {
      attachments.push({
        filename: "audio-answer.webm",
        content: audioBuf,
        contentType: "audio/webm",
      });
      blobUrlsToClean.push(audioUrl);
    }
  }

  const correct = MCQ_QUESTIONS.filter(
    (q) => (mcqAnswers || {})[q.id] === q.answerIndex,
  ).length;
  const scoreLine = `${correct} / ${MCQ_QUESTIONS.length}`;

  const bodyHtml = `
    <p><strong>${escapeHtml(name)}</strong> (${escapeHtml(email)}) submitted the assessment.</p>
    <p>MCQ score: <strong>${scoreLine}</strong></p>
    ${tabSwitchWarnings ? `<p style="color:#b91c1c">Proctoring notice: ${tabSwitchWarnings} tab-switch warning(s) during the test.</p>` : ""}
    <p>Full quiz answers, the technical video answer, and the audio answer are attached.</p>
  `;

  const results = await Promise.allSettled([
    sendResultEmail({ name, email, bodyHtml, attachments }),
    // notifySlack({
    //   name,
    //   email,
    //   mcqScoreLine: scoreLine,
    //   tabSwitchWarnings: tabSwitchWarnings || 0,
    //   attachments,
    // }),
  ]);

  const emailFailed = results[0].status === "rejected";
  // const slackFailed = results[1].status === "rejected";
  if (emailFailed)
    console.error(
      "[submit] email failed:",
      (results[0] as PromiseRejectedResult).reason,
    );
  // if (slackFailed)
  //   console.error(
  //     "[submit] slack failed:",
  //     (results[1] as PromiseRejectedResult).reason,
  //   );

  // Best-effort cleanup of the temporary Blob files now that they're emailed/posted.
  // If this fails for any reason, it's not fatal — it just leaves a file in Blob storage.
  await Promise.allSettled(
    blobUrlsToClean.map((url) => del(url).catch(() => null)),
  );

  return NextResponse.json({
    ok: true,
    scoreLine,
    warnings: { emailFailed },
  });
}

async function fetchAsBuffer(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] as string,
  );
}
