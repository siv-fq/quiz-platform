type Attachment = { filename: string; content: Buffer; contentType?: string };

/**
 * Sends a single email (via the free Resend API) with all attachments —
 * the PDF summary, the video answer and the audio answer — bundled into
 * one message, exactly as requested.
 *
 * Resend's total request size limit is ~40MB, which comfortably fits a
 * short webcam clip + a short audio clip + a PDF. If candidates record much
 * longer answers you may hit that ceiling — see README for the fallback.
 */
export async function sendResultEmail(opts: {
  name: string;
  email: string;
  subjectSuffix?: string;
  bodyHtml: string;
  attachments: Attachment[];
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.RESULTS_TO_EMAIL;
  const from = process.env.RESULTS_FROM_EMAIL || 'onboarding@resend.dev';

  if (!apiKey || !to) {
    console.warn('[email] RESEND_API_KEY or RESULTS_TO_EMAIL not set — skipping email send.');
    return { skipped: true };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: to.split(',').map((s) => s.trim()),
      subject: `Assessment submission — ${opts.name} (${opts.email})${opts.subjectSuffix || ''}`,
      html: opts.bodyHtml,
      attachments: opts.attachments.map((a) => ({
        filename: a.filename,
        content: a.content.toString('base64')
      }))
    })
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Resend API error (${res.status}): ${text}`);
  }

  return res.json();
}
