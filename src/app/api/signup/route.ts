import { NextResponse } from 'next/server';
import { adminAuth } from '@/app/lib/firebase-admin'; 
import { supabaseAdmin } from '@/app/lib/supabase'; 
import * as admin from 'firebase-admin'; // 👈 Added for the Firestore Bridge

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    // 🛡️ TS NULL CHECK
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Database connection failed.' }, { status: 500 });
    }

    const body = await request.json().catch(() => null);
    const role = body?.role;
    if (role !== 'user' && role !== 'reagent' && role !== 'hoadmin') {
      return NextResponse.json({ error: 'Invalid registration role.' }, { status: 400 });
    }
    const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    const identity = token ? await adminAuth.verifyIdToken(token, true).catch(() => null) : null;
    if (!identity) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
    if (identity.uid !== body.firebaseUid) {
      return NextResponse.json({ error: 'Account mismatch.' }, { status: 403 });
    }
    const firebaseUid = identity.uid;
    const {
      fullName,
      email,
      phone,
      businessName,
      whatsappNumber,
      city,
      specialty,
      bio,
      photoUrl,
      coverPhoto,
      slug,
      authMethod,
    } = body;

    if (![email, fullName, phone].every(v => typeof v === 'string' && v.trim())) {
      return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 });
    }

    // 1. Format Phone Number
    let formattedPhone = phone.trim();
    if (!formattedPhone.startsWith('+')) {
      if (formattedPhone.startsWith('0')) formattedPhone = formattedPhone.substring(1);
      if (!formattedPhone.startsWith('252')) formattedPhone = `252${formattedPhone}`;
      formattedPhone = `+${formattedPhone}`;
    }

    const profile = {
      email: identity.email ?? email.trim(),
      emailVerified: identity.email_verified === true,
      name: fullName.trim(), phone: formattedPhone, photoUrl: photoUrl || '',
      role, slug: slug || '',
    };
    // Only initialize plan and moderation defaults on first registration.
    const { error: insertError } = await supabaseAdmin.from('users').upsert({
      ...profile, _id: firebaseUid, uid: firebaseUid, authMethod: authMethod || 'email_password',
      planTier: 'free', isBanned: false, status: 'active', createdAt: new Date().toISOString(),
    }, { onConflict: '_id', ignoreDuplicates: true });
    if (insertError) throw insertError;

    // Permit retries and upgrades from user, never reassignment of privileged accounts.
    const saved = await supabaseAdmin.from('users').update(profile)
      .eq('_id', firebaseUid).in('role', ['user', role]).select('_id').maybeSingle();
    if (saved.error) throw saved.error;
    if (!saved.data) {
      return NextResponse.json({ error: 'Existing role cannot be changed here.' }, { status: 403 });
    }

    // 3. If Role is Agent (reagent), Store in Supabase 'agents' table
    if (role === 'reagent') {
      const agencyData = {
        _id: firebaseUid, 
        userid: firebaseUid,
        agencyName: businessName?.trim() || fullName.trim(),
        agentVerified: false,
        isVerified: false,
        analytics: { clicks: 0, leads: 0, views: 0 },
        bio: bio?.trim() || '',
        coverPhoto: coverPhoto || '',
        email: profile.email,
        featured: false,
        isFeatured: false,
        joinDate: new Date().toISOString(),
        name: businessName?.trim() || fullName.trim(),
        phone: formattedPhone,
        planTier: 'free',
        profileImageUrl: photoUrl || '',
        slug: slug || '',
        status: 'active',
        city: city?.trim() || '',
        ownerName: fullName.trim(),
        whatsappNumber: whatsappNumber?.trim() || formattedPhone,
        type: 'reagent',
        specialties: [specialty || 'Residential'] 
      };

      // ✅ CHANGED: Uses upsert to prevent duplicate key errors
      const { error: agentError } = await supabaseAdmin.from('agents').upsert([agencyData], { onConflict: '_id', ignoreDuplicates: true });
      
      if (agentError) {
        console.error('Supabase Agent Insert Error:', agentError);
        // 🚨 REMOVED: Do not delete the user from Firebase or Supabase. Just return the error so we can fix the database constraint.
        return NextResponse.json({ error: 'Agent registration failed.' }, { status: 500 });
      }
    }

    // 4. 🚨 CRITICAL FIX: THE FIRESTORE LEGACY BRIDGE 
    // Create a stub document in Firestore so your legacy Security Rules pass
    try {
      const db = admin.firestore();
      const ref = db.collection('users').doc(firebaseUid);
      await db.runTransaction(async tx => {
        const current = await tx.get(ref);
        const prior = current.get('role');
        if (prior != null && prior !== 'user' && prior !== role) return;
        tx.set(ref, {
          role, email: profile.email, name: profile.name, isMigratedToSupabase: true,
          ...(!current.exists ? { createdAt: admin.firestore.FieldValue.serverTimestamp() } : {}),
        }, { merge: true });
      });
    } catch (fsError) {
      console.warn('Non-critical: Failed to create Firestore user stub', fsError);
    }

    return NextResponse.json({ 
      success: true, 
      uid: firebaseUid, 
      message: 'Account created and stored successfully in Supabase!' 
    }, { status: 201 });

  } catch (error) {
    console.error('Signup API Route Error:', error);
    return NextResponse.json({ error: 'Registration could not be completed.' }, { status: 500 });
  }
}