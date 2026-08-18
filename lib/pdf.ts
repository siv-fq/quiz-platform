import { PDFDocument, StandardFonts, rgb, PDFPage, PDFFont } from 'pdf-lib';
import { MCQ_QUESTIONS, VIDEO_QUESTION, AUDIO_QUESTION } from './questions';

export type SubmissionPayload = {
  name: string;
  email: string;
  startedAt: number;
  submittedAt: number;
  mcqAnswers: Record<string, number | null>; // questionId -> selected option index
  tabSwitchWarnings: number;
};

const MARGIN = 50;
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(trial, size) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = trial;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildResultPdf(payload: SubmissionPayload): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const newPageIfNeeded = (needed: number) => {
    if (y - needed < MARGIN) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
    }
  };

  const drawText = (text: string, opts: { size?: number; font?: PDFFont; color?: [number, number, number]; gap?: number } = {}) => {
    const size = opts.size ?? 11;
    const f = opts.font ?? font;
    const color = opts.color ? rgb(...opts.color) : rgb(0.08, 0.09, 0.12);
    const lines = wrapText(text, f, size, PAGE_WIDTH - MARGIN * 2);
    for (const line of lines) {
      newPageIfNeeded(size + 6);
      page.drawText(line, { x: MARGIN, y, size, font: f, color });
      y -= size + 6;
    }
    y -= opts.gap ?? 4;
  };

  drawText('FinalQuadrant — Junior Full Stack Developer Assessment', { size: 16, font: bold, gap: 10 });
  drawText(`Candidate: ${payload.name}`, { size: 12 });
  drawText(`Email: ${payload.email}`, { size: 12 });
  drawText(`Started: ${new Date(payload.startedAt).toLocaleString()}`, { size: 10, color: [0.4, 0.4, 0.45] });
  drawText(`Submitted: ${new Date(payload.submittedAt).toLocaleString()}`, { size: 10, color: [0.4, 0.4, 0.45] });
  const durationMin = Math.round((payload.submittedAt - payload.startedAt) / 60000);
  drawText(`Time taken: ${durationMin} minute(s)`, { size: 10, color: [0.4, 0.4, 0.45], gap: 6 });

  if (payload.tabSwitchWarnings > 0) {
    drawText(`Proctoring notice: candidate left/switched tabs ${payload.tabSwitchWarnings} time(s) during the test.`, {
      size: 10,
      font: bold,
      color: [0.7, 0.15, 0.1],
      gap: 10
    });
  }

  let correct = 0;
  drawText('Section A — Multiple Choice', { size: 13, font: bold, gap: 8 });
  MCQ_QUESTIONS.forEach((q, idx) => {
    const selected = payload.mcqAnswers[q.id];
    const isCorrect = selected != null && selected === q.answerIndex;
    if (isCorrect) correct += 1;
    drawText(`${idx + 1}. ${q.prompt}`, { size: 11, font: bold, gap: 2 });
    const selectedText = selected != null ? q.options[selected] : '(not answered)';
    drawText(`Answer: ${selectedText}`, {
      size: 10,
      color: isCorrect ? [0.1, 0.5, 0.2] : [0.6, 0.15, 0.1],
      gap: 8
    });
  });
  drawText(`MCQ score: ${correct} / ${MCQ_QUESTIONS.length}`, { size: 12, font: bold, gap: 14 });

  drawText('Section B — Technical Question (video answer attached separately)', { size: 13, font: bold, gap: 6 });
  drawText(VIDEO_QUESTION.prompt, { size: 10, gap: 14 });

  drawText('Section C — Audio Question (audio answer attached separately)', { size: 13, font: bold, gap: 6 });
  drawText(AUDIO_QUESTION.prompt, { size: 10, gap: 4 });

  return doc.save();
}
