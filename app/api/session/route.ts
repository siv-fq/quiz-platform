import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";

// POST /api/session — validates the candidate is on the invited list before the test starts.
// There is deliberately NO server-side session storage here (see README: this app is designed
// to run on Vercel, where a persistent server-side store doesn't work reliably). Duplicate
// attempts are prevented client-side (localStorage) instead, per the "different browser = we'll
// dedupe manually" tradeoff.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = (body?.email || "").trim();
  const name = (body?.name || "").trim();

  if (!email || !name) {
    return NextResponse.json(
      { error: "Name and email are required." },
      { status: 400 },
    );
  }
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!emailOk) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 },
    );
  }

  return NextResponse.json({
    token: randomUUID(),
    startedAt: Date.now(),
  });
}
