import { actorFor, denied } from '@/app/api/actor';
import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminStorage } from '@/app/lib/firebase-admin'; // Standardized import path

export const dynamic = 'force-dynamic';

// ==========================================
// UPLOAD FILE (POST)
// ==========================================
export async function POST(request: NextRequest) {
  try {
    // 1. Verify User is Authenticated
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized. Missing or invalid token.' }, { status: 401 });
    }
    
    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await adminAuth.verifyIdToken(token, true);

    // 2. Extract File from FormData
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const folder = formData.get('folder') as string || 'general'; // e.g., 'properties', 'hotels'

    if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(folder)) return denied(400);
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // 3. Convert File to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 4. Upload to Firebase Admin Storage
    const bucket = adminStorage.bucket();
    const safeFileName = file.name ? file.name.replace(/[^a-zA-Z0-9_.-]/g, '_') : 'uploaded_file';
    const fileName = `${folder}/${decodedToken.uid}_${Date.now()}_${safeFileName}`;
    const fileRef = bucket.file(fileName);

    await fileRef.save(buffer, {
      metadata: {
        metadata: { ownerUid: decodedToken.uid },
        contentType: file.type || 'application/octet-stream',
      },
    });

    // 5. Make Public and Get URL
    await fileRef.makePublic();
    const publicUrl = fileRef.publicUrl();

    return NextResponse.json({ url: publicUrl }, { status: 200 });

  } catch (error: any) {
    console.error('Upload error:', error.message);
    return NextResponse.json({ error: 'Failed to upload image' }, { status: 500 });
  }
}

// ==========================================
// DELETE FILE (DELETE)
// ==========================================
export async function DELETE(request: NextRequest) {
  const actor = await actorFor(request);
  if (!actor) return denied(401);
  const body = await request.json().catch(() => null);
  const bucket = adminStorage.bucket();
  const prefix = 'https://storage.googleapis.com/' + bucket.name + '/';
  if (typeof body?.fileUrl !== 'string' || !body.fileUrl.startsWith(prefix)) return denied(400);
  try {
    const key = decodeURIComponent(body.fileUrl.slice(prefix.length).split(/[?#]/)[0]);
    if (!key || key.split('/').some(part => !part || part === '..' || part === '.')) return denied(400);
    const file = bucket.file(key);
    const [metadata] = await file.getMetadata();
    if (!actor.admin && metadata.metadata?.ownerUid !== actor.uid) return denied();
    if (!metadata.generation) return denied();
    await file.delete({ ifGenerationMatch: metadata.generation });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'File unavailable or changed.' }, { status: 409 });
  }
}
