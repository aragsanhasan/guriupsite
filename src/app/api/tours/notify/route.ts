import { NextResponse, NextRequest } from 'next/server';
import { actorFor, denied } from '@/app/api/actor';
import { adminMessaging } from '@/app/lib/firebase-admin';
import { supabaseAdmin } from '@/app/lib/supabase';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }
    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;
    if (!actor.admin) return denied();

    // ---------------------------------------------------------
    // 2. VALIDATE PAYLOAD
    // ---------------------------------------------------------
    const body = await request.json();
    const { title, messageBody, topic } = body;

    if (!title || !messageBody) {
      return NextResponse.json({ error: 'Missing title or message body' }, { status: 400 });
    }

    // ---------------------------------------------------------
    // 3. LOG TO SUPABASE HISTORY (Replaced Firestore)
    // ---------------------------------------------------------
    const { error: dbError } = await supabaseAdmin.from('notifications').insert([{
      title: title,
      body: messageBody,
      sentBy: uid,
      topic: topic || 'all_users',
      createdAt: new Date().toISOString()
    }]);

    if (dbError) {
      console.error('Failed to log notification to Supabase:', dbError);
      // We log the error but don't stop the push notification from sending
    }

    // ---------------------------------------------------------
    // 4. TRIGGER FCM PUSH NOTIFICATION
    // ---------------------------------------------------------
    const message = {
      notification: {
        title: title,
        body: messageBody,
      },
      topic: topic || 'all_users', // Default to all_users
    };

    const response = await adminMessaging.send(message);
    
    return NextResponse.json({ 
      success: true, 
      messageId: response 
    }, { status: 200 });

  } catch (error: any) {
    console.error('Error sending notification:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
