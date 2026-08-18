type Attachment = { filename: string; content: Buffer; contentType?: string };

/**
 * Posts a summary message to Slack via an Incoming Webhook, then — if a bot
 * token + channel ID are also configured — uploads the PDF/video/audio as
 * replies in the same thread, so the whole submission (text + files) reads
 * as one thread.
 *
 * A plain Incoming Webhook alone CANNOT upload files (Slack limitation), so
 * file upload only happens when SLACK_BOT_TOKEN + SLACK_CHANNEL_ID are set.
 * If you only configure the webhook, you'll get the text summary and the
 * files will still be delivered via email.
 */
export async function notifySlack(opts: {
  name: string;
  email: string;
  mcqScoreLine: string;
  tabSwitchWarnings: number;
  attachments: Attachment[];
}) {
  const webhook = process.env.SLACK_WEBHOOK_URL;
  const botToken = process.env.SLACK_BOT_TOKEN;
  const channel = process.env.SLACK_CHANNEL_ID;

  const summaryLines = [
    `*New assessment submission*`,
    `*Candidate:* ${opts.name}`,
    `*Email:* ${opts.email}`,
    `*Score:* ${opts.mcqScoreLine}`
  ];
  if (opts.tabSwitchWarnings > 0) {
    summaryLines.push(`:warning: Tab-switch warnings during test: ${opts.tabSwitchWarnings}`);
  }
  const summaryText = summaryLines.join('\n');

  let threadTs: string | undefined;

  if (botToken && channel) {
    const res = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${botToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ channel, text: summaryText })
    });
    const json = await res.json();
    if (json.ok) threadTs = json.ts;
    else console.warn('[slack] chat.postMessage failed:', json.error);

    for (const att of opts.attachments) {
      await uploadFileToSlack({ botToken, channel, threadTs, attachment: att });
    }
  } else if (webhook) {
    await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: summaryText })
    });
  } else {
    console.warn('[slack] No SLACK_WEBHOOK_URL or SLACK_BOT_TOKEN/SLACK_CHANNEL_ID set — skipping Slack notify.');
  }
}

async function uploadFileToSlack(args: {
  botToken: string;
  channel: string;
  threadTs?: string;
  attachment: Attachment;
}) {
  const { botToken, channel, threadTs, attachment } = args;
  try {
    // Slack's modern 3-step upload flow.
    const urlRes = await fetch('https://slack.com/api/files.getUploadURLExternal', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${botToken}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        filename: attachment.filename,
        length: String(attachment.content.length)
      })
    });
    const urlJson = await urlRes.json();
    if (!urlJson.ok) {
      console.warn('[slack] getUploadURLExternal failed:', urlJson.error);
      return;
    }

    await fetch(urlJson.upload_url, {
      method: 'POST',
      body: attachment.content
    });

    const completeRes = await fetch('https://slack.com/api/files.completeUploadExternal', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${botToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        files: [{ id: urlJson.file_id, title: attachment.filename }],
        channel_id: channel,
        ...(threadTs ? { thread_ts: threadTs } : {})
      })
    });
    const completeJson = await completeRes.json();
    if (!completeJson.ok) {
      console.warn('[slack] completeUploadExternal failed:', completeJson.error);
    }
  } catch (err) {
    console.warn('[slack] file upload error:', err);
  }
}
