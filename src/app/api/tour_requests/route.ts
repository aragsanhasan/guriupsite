import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/app/lib/supabase';
import { actorFor, denied } from '@/app/api/actor';
import { record } from '@/app/api/ownership';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    if (!supabaseAdmin) return NextResponse.json({ error: 'Server error' }, { status: 500 });
    
    const decodedToken = await actorFor(request);
    if (!decodedToken && request.headers.has('authorization')) return denied(401);
    const payload = await request.json();
    
    const { propertyId, propertyName, userName, userPhone, date, time, idempotencyKey } = payload;
    const property = await record('property', propertyId);
    if (!property?.agentId) return denied(400);
    const agentId = property.agentId;
    
    if (!propertyId || !date || !time) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const _id = idempotencyKey || crypto.randomUUID();

    const { data, error } = await supabaseAdmin
      .from('tour_requests')
      .insert([{
        _id,
        propertyId,
        propertyName,
        agentId,
        userName,
        userPhone,
        userId: decodedToken?.uid || 'anonymous_web',
        date,
        time,
        status: 'pending',
        timestamp: new Date().toISOString()
      }])
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
         return NextResponse.json({ error: 'Duplicate request detected.' }, { status: 409 });
      }
      throw error;
    }

    return NextResponse.json({ success: true, tour: data }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PATCH: Agent updating the tour status
export async function PATCH(request: Request) {
  try {
    if (!supabaseAdmin) return NextResponse.json({ error: 'Server error' }, { status: 500 });

    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;

    const { id, status } = await request.json();
    if (!id || !status) return NextResponse.json({ error: 'Missing id or status' }, { status: 400 });

    let change = supabaseAdmin.from('tour_requests').update({ status }).eq('_id', id);
    if (!actor.admin) change = change.eq('agentId', uid);
    const { data, error } = await change.select().maybeSingle();
    if (error) throw error;
    if (!data) return denied();
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
