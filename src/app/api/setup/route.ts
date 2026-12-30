import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/app/lib/supabase';
import { actorFor, denied } from '@/app/api/actor';
import * as admin from 'firebase-admin';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;
    if (actor.admin || !/^[\w-]+$/.test(uid)) return denied();
    if (!supabaseAdmin) return denied(503);
    const formData = await request.formData();
    const file = formData.get('image');
    const { data: profile, error } = await supabaseAdmin.from('users')
      .select('role').eq('_id', uid).maybeSingle();
    const role = profile?.role;
    if (error || !['user', 'reagent', 'hoadmin'].includes(role) ||
        formData.getAll('role').some(value => value !== role)) return denied();
    if (!(file instanceof File)) return Response.json({error:'Image required'}, {status:400});

    // 3. Upload Image to Firebase Storage (Replaces Supabase Storage)[cite: 20]
    const fileBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(fileBuffer);
    const fileExt = file.name.split('.').pop()?.replace(/[^a-z0-9]/gi, '') || 'jpg';
    const fileName = `${uid}_${Date.now()}.${fileExt}`;
    const filePath = `profile_images/${fileName}`;

    const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    if (!bucketName) {
      throw new Error('Server Configuration Error: Firebase Storage bucket not defined.');
    }

    const bucket = admin.storage().bucket(bucketName);
    const fileRef = bucket.file(filePath);

    // Save directly to Firebase Storage bucket
    await fileRef.save(buffer, {
      metadata: { contentType: file.type, metadata: { ownerUid: uid } },
    });

    // Generate the standard Firebase Storage download URL
    const downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(filePath)}?alt=media`;

    // 4. Update the User record in Supabase (Handling both ID conventions safely)[cite: 20]
    const { error: userError } = await supabaseAdmin
      .from('users')
      .update({ photoUrl: downloadUrl, onboardingCompleted: true })
      .eq('_id', uid).eq('role', role).select('_id').single();

    if (userError) throw userError;

    // 5. Update the Agent or Hotel record in Supabase[cite: 20]
    if (role === 'reagent') {
      await supabaseAdmin
        .from('agents')
        .update({ profileImageUrl: downloadUrl })
        .eq('_id', uid);

    } else if (role === 'hoadmin') {
      // CRITICAL FIX: Query by hotelAdminId or ownerId, NOT matching hotel ID to user UID[cite: 20]
      const { data: hotelData } = await supabaseAdmin
        .from('hotels')
        .select('id, _id, images')
        .or(`hotelAdminId.eq.${uid},ownerId.eq.${uid}`)
        .single();

      if (hotelData) {
        const targetHotelId = hotelData._id;
        const currentImages = Array.isArray(hotelData.images) ? hotelData.images : [];
        
        await supabaseAdmin
          .from('hotels')
          .update({ images: [downloadUrl, ...currentImages] })
          .eq('_id', targetHotelId).or('hotelAdminId.eq.' + uid + ',ownerId.eq.' + uid);
      }
    }

    return NextResponse.json({ success: true, url: downloadUrl }, { status: 200 });

  } catch (error: any) {
    console.error('Setup API Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
