import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/app/lib/supabase';
import { actorFor, denied } from '@/app/api/actor';
import { record } from '@/app/api/ownership';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }

    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;

    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get('agentId');

    let query = supabaseAdmin.from('tour_requests').select('*');
    
    // Fetch tours for a specific agent, or for the logged-in user
    if (agentId) {
      if (!actor.admin && agentId !== uid) return denied();
      query = query.eq('agentId', agentId);
    } else {
      query = query.eq('userId', uid);
    }

    const { data, error } = await query.order('timestamp', { ascending: false });

    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error('Tour Fetch Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// =========================================================
// POST: CREATE NEW TOUR REQUEST (From Flutter / Web)
// =========================================================
export async function POST(request: Request) {
  try {
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }

    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;
    const body = await request.json();
    const property = await record('property', body.propertyId);
    if (!property?.agentId) return denied(400);
    body.userId = uid;
    body.agentId = property.agentId;
    body.status = 'pending';

    const { data, error } = await supabaseAdmin
      .from('tour_requests')
      .insert([body])
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error: any) {
    console.error('Tour Create Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// =========================================================
// PATCH: UPDATE TOUR STATUS (Approve / Cancel)
// =========================================================
export async function PATCH(request: Request) {
  try {
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }
    
    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;

    const body = await request.json();
    const { id, status } = body;

    if (!id || !status) {
      return NextResponse.json({ error: 'Missing id or status.' }, { status: 400 });
    }

    let change = supabaseAdmin.from('tour_requests').update({ status }).eq('_id', id);
    if (!actor.admin) change = change.eq('agentId', uid);
    const { data, error } = await change.select().maybeSingle();
    if (error) throw error;
    if (!data) return denied();

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error('Tour Update Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
