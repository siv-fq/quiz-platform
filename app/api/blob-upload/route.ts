import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextResponse } from 'next/server';

// This route does NOT receive the video/audio bytes itself — the browser uploads
// those directly to Vercel Blob storage. This route only issues a short-lived,
// scoped upload token and gets notified once the upload finishes. That's what lets
// this app hand large recordings on Vercel, where a normal API route request body
// is capped at 4.5MB.
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as HandleUploadBody;

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        return {
          allowedContentTypes: ['video/webm', 'audio/webm'],
          addRandomSuffix: true,
          maximumSizeInBytes: 300 * 1024 * 1024, // 300MB safety ceiling per file
          tokenPayload: JSON.stringify({ pathname })
        };
      },
      onUploadCompleted: async ({ blob }) => {
        // Nothing to persist here — the browser gets the blob URL back directly
        // and includes it in the /api/submit call.
        console.log('[blob-upload] completed:', blob.url);
      }
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
