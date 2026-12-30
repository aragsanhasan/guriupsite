import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/app/lib/supabase';
import { actorFor, denied } from '@/app/api/actor';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    if (!supabaseAdmin) return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    const { searchParams } = new URL(request.url);
    const hotelId = searchParams.get('hotelId');
    
    // 🛡️ FIX: Fetch from hotel_reviews using exact DB column "hotel_id"
    let query = supabaseAdmin.from('hotel_reviews').select('*');
    if (hotelId && hotelId !== 'undefined') {
      query = query.eq('hotel_id', hotelId); 
    }
    
    const { data, error } = await query.order('createdAt', { ascending: false });
    
    if (error) {
       // Fallback to reviews table using targetId if hotel_reviews fails
       const fallback = await supabaseAdmin.from('reviews').select('*').eq('targetId', hotelId || '').order('createdAt', { ascending: false });
       return NextResponse.json(fallback.data || []);
    }
    
    return NextResponse.json(data || []);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST: Create Review (Requires Auth)
export async function POST(request: Request) {
  try {
    if (!supabaseAdmin) return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });

    const decodedToken = await actorFor(request);
    if (!decodedToken) return denied(401);

    const body = await request.json();
    const { targetId, targetType, hotelId, rating, comment } = body;

    const finalTargetType = targetType || (hotelId ? 'hotel' : 'unknown');
    const finalTargetId = targetId || hotelId;

    if (!finalTargetId || !rating) {
      return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 });
    }

    // 🛡️ FIX: Remove "id" completely. Only use "_id" to match database schema.
    const basePayload: any = {
      _id: crypto.randomUUID(), 
      userId: decodedToken.uid,
      userName: decodedToken.name || 'Verified User',
      rating: Number(rating),
      comment: comment || '',
      createdAt: new Date().toISOString(),
    };

    if (finalTargetType === 'hotel') {
      // 🛡️ FIX: Write to hotel_reviews using "hotel_id"
      basePayload.hotel_id = finalTargetId;
      const { error } = await supabaseAdmin.from('hotel_reviews').insert([basePayload]);
      if (error) throw error;
    } else {
      // 🛡️ FIX: Write to general reviews/agents using "targetId"
      basePayload.targetId = finalTargetId;
      basePayload.targetType = finalTargetType;
      basePayload.status = 'approved'; 
      const { error } = await supabaseAdmin.from('reviews').insert([basePayload]);
      if (error) throw error;
    }

    return NextResponse.json({ message: 'Review posted successfully!' }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Something went wrong.' }, { status: 500 });
  }
}

// DELETE: Moderate Review (Requires admin, hoadmin, or reagent)
export async function DELETE(request: Request) {
  try {
    if (!supabaseAdmin) return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    
    const actor = await actorFor(request);
    if (!actor) return denied(401);
    const uid = actor.uid;

    const { searchParams } = new URL(request.url);
    const reviewId = searchParams.get('id');
    const tableType = searchParams.get('type') || 'reviews';

    if (!reviewId) return NextResponse.json({ error: 'Review ID required' }, { status: 400 });

    if (tableType !== 'reviews' && tableType !== 'hotel_reviews') return denied(400);
    let change = supabaseAdmin.from(tableType).delete().eq('_id', reviewId);
    if (!actor.admin) change = change.eq('userId', uid);
    const { data, error } = await change.select('_id').maybeSingle();
    if (error) throw error;
    if (!data) return denied();

    return NextResponse.json({ success: true, message: 'Review deleted successfully.' });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
