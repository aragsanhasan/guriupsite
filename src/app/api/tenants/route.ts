import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/app/lib/supabase';
import { actorFor, denied } from '@/app/api/actor';
import { record, isAgent } from '@/app/api/ownership';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    // 🛡️ TS NULL CHECK
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }

    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;
    if (!actor.admin && !await isAgent(uid)) return denied();

    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get('agentId');
    const propertyId = searchParams.get('propertyId');

    let query = supabaseAdmin
      .from('tenants')
      .select('*')
      .order('createdAt', { ascending: false });
    
    // Optional query filters
    if (!actor.admin && agentId && agentId !== uid) return denied();
    if (!actor.admin || agentId) query = query.eq('agentId', actor.admin ? agentId : uid);
    if (propertyId) {
      query = query.eq('propertyId', propertyId);
    }

    const { data: tenants, error } = await query;
    if (error) throw error;
    
    return NextResponse.json({ success: true, tenants }, { status: 200 });
  } catch (error: any) {
    console.error('Tenants GET Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// =========================================================
// POST: ONBOARD NEW TENANT (Secured)
// =========================================================
export async function POST(request: Request) {
  try {
    // 🛡️ TS NULL CHECK
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }

    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;
    if (!actor.admin && !await isAgent(uid)) return denied();
    const tenantData = await request.json();
    if (!actor.admin && tenantData.agentId && tenantData.agentId !== uid) return denied();
    tenantData.agentId = actor.admin ? tenantData.agentId || uid : uid;
    if (tenantData.propertyId && (await record('property', tenantData.propertyId))?.agentId !== tenantData.agentId) return denied();

    const { data, error } = await supabaseAdmin
      .from('tenants')
      .insert([{ 
        ...tenantData, 
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }])
      .select()
      .single();

    if (error) throw error;
    
    return NextResponse.json({ success: true, tenant: data }, { status: 201 });
  } catch (error: any) {
    console.error('Tenants POST Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// =========================================================
// PATCH: UPDATE EXISTING TENANT (Secured)
// =========================================================
export async function PATCH(request: Request) {
  try {
    // 🛡️ TS NULL CHECK
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }

    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;
    if (!actor.admin && !await isAgent(uid)) return denied();

    const body = await request.json();
    const { id, _id, ...updateData } = body;
    const targetId = id || _id;

    if (!targetId) {
      return NextResponse.json({ error: 'Tenant ID is required for updating.' }, { status: 400 });
    }

    const tenant = await record('tenants', targetId);
    if (!tenant?._id || (!actor.admin && tenant.agentId !== uid)) return denied();
    if (updateData.agentId !== undefined && updateData.agentId !== tenant.agentId) return denied();
    delete updateData.agentId;
    if (updateData.propertyId && (await record('property', updateData.propertyId))?.agentId !== tenant.agentId) return denied();
    let change = supabaseAdmin.from('tenants').update({ ...updateData, updatedAt: new Date().toISOString() })
      .eq('_id', tenant._id);
    if (!actor.admin) change = change.eq('agentId', uid);
    const { data, error } = await change.select().maybeSingle();
    if (error) throw error;
    if (!data) return denied();
    
    return NextResponse.json({ success: true, tenant: data }, { status: 200 });
  } catch (error: any) {
    console.error('Tenants PATCH Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// =========================================================
// DELETE: REMOVE TENANT (Secured)
// =========================================================
export async function DELETE(request: Request) {
  try {
    // 🛡️ TS NULL CHECK
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }

    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;
    if (!actor.admin && !await isAgent(uid)) return denied();

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const _id = searchParams.get('_id');
    const targetId = id || _id;

    if (!targetId) {
      return NextResponse.json({ error: 'Tenant ID is required for deletion.' }, { status: 400 });
    }

    const tenant = await record('tenants', targetId);
    if (!tenant?._id || (!actor.admin && tenant.agentId !== uid)) return denied();
    let change = supabaseAdmin.from('tenants').delete().eq('_id', tenant._id);
    if (!actor.admin) change = change.eq('agentId', uid);
    const { data, error } = await change.select('_id').maybeSingle();
    if (error) throw error;
    if (!data) return denied();

    return NextResponse.json({ success: true, message: 'Tenant successfully removed.' }, { status: 200 });
  } catch (error: any) {
    console.error('Tenants DELETE Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
