import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/app/lib/supabase';
import { actorFor, denied } from '@/app/api/actor';
import { hotelOwner, record } from '@/app/api/ownership';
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
    const isAdmin = actor.admin;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const userId = searchParams.get('userId');
    const hotelId = searchParams.get('hotelId');
    const type = searchParams.get('type') || 'bookings';
    
    // 🛡️ CRITICAL FIX: Fetch food_orders from the JSONB column in the hotels table
    if (type === 'food_orders') {
      if (!hotelId) return denied(400);
      const hotel = await record('hotels', hotelId);
      if (!hotel || (!isAdmin && !await hotelOwner(uid, hotelId))) return denied();
      return NextResponse.json(hotel.room_service_orders || []);
    }

    const table = 'bookings';

    // --- SCENARIO A: SINGLE BOOKING FETCH ---
    if (id) {
      const { data, error } = await supabaseAdmin
        .from(table)
        .select('*')
        .eq('_id', id) // ONLY query the _id column
        .maybeSingle();

      if (error) throw error;
      if (!data) return NextResponse.json({ error: 'Record not found' }, { status: 404 });

      // Gatekeeper: Must be admin, the user who booked it, OR the hotel admin
      if (!isAdmin && data.userId !== uid && !await hotelOwner(uid, data.hotelId)) return denied();
      return NextResponse.json(data);
    }

    // --- SCENARIO B: LIST FETCH (By User or By Hotel) ---
    let query = supabaseAdmin.from(table).select('*');

    if (userId) {
      // Security: Users can only fetch their own bookings (unless system admin)
      if (!isAdmin && uid !== userId) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      query = query.eq('userId', userId);
    } else if (hotelId) {
      if (!isAdmin && !await hotelOwner(uid, hotelId)) return denied();
      query = query.eq('hotelId', hotelId);
    } else {
      return NextResponse.json({ error: 'Missing parameters. Provide userId or hotelId.' }, { status: 400 });
    }

    const { data, error } = await query.order('createdAt', { ascending: false });
    
    if (error) {
      // Graceful fallback if room_service_orders table doesn't exist yet to prevent 500 crash
      if (type === 'food_orders') return NextResponse.json([]);
      throw error;
    }
    return NextResponse.json(data || []);

  } catch (error: any) {
    console.error('Bookings GET Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// =========================================================
// POST: CREATE BOOKING / FOOD ORDER (Secured)
// =========================================================
export async function POST(request: Request) {
  try {
    // 🛡️ TS NULL CHECK
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server error: Admin client missing.' }, { status: 500 });
    }

    const actor = await actorFor(request);
    if (!actor && request.headers.has('authorization')) return denied(401);
    const payload = await request.json();
    const type = payload.type || 'bookings';
    const table = type === 'food_orders' ? 'room_service_orders' : 'bookings';
    delete payload.type;
    const manual = payload.source === 'admin_manual';
    if (!payload.hotelId) return denied(400);
    if (payload.roomId && (typeof payload.roomId !== 'string' || !/^[\w-]+$/.test(payload.roomId))) return denied(400);
    if (payload.roomTypeId && payload.roomTypeId !== payload.roomId) return denied(400);
    delete payload.user_id;
    delete payload.hotel_id;
    if (manual) {
      if (!actor) return denied(401);
      if (!actor.admin && !await hotelOwner(actor.uid, payload.hotelId)) return denied();
      payload.userId = 'guest';
    } else {
      payload.userId = actor?.uid || 'guest';
      payload.status = 'pending';
      if (type !== 'food_orders') payload.paymentStatus = 'pending';
    }
    if (payload.physicalRoomId && (!manual ||
        (await record('physical_rooms', payload.physicalRoomId))?.hotelId !== payload.hotelId)) return denied();
    if (type !== 'food_orders' && !manual && !payload.roomId) return denied(400);
    const room = payload.roomId ? await record('rooms', payload.roomId) : null;
    if (payload.roomId && room?.hotelId !== payload.hotelId) return denied(400);
    
    // --- 1. IDEMPOTENCY FIX ---
    // Use the client's idempotencyKey to prevent duplicate network retries
    payload._id = payload.idempotencyKey || crypto.randomUUID(); 
    delete payload.id; 
    delete payload.idempotencyKey; // Remove before inserting into DB

    // --- 2. SERVER-SIDE PRICING & AVAILABILITY FIX ---
    if (type !== 'food_orders' && !manual && room) {
      const roomData = room;

      // B. Recalculate Price Securely
      const authoritativePrice = Number(roomData.basePrice || roomData.pricePerNight || roomData.price || 0);
      const reqIn = new Date(payload.checkIn);
      const reqOut = new Date(payload.checkOut);
      reqIn.setHours(0,0,0,0);
      reqOut.setHours(0,0,0,0);
      
      const diffDays = Math.round((reqOut.getTime() - reqIn.getTime()) / (1000 * 60 * 60 * 24));
      const nights = diffDays > 0 ? diffDays : 1;
      const requestedRooms = Number(payload.roomCount || 1);
      
      payload.totalAmount = authoritativePrice * requestedRooms * nights;

      // C. Server-Side Overlap/Concurrency Check
      const totalUnits = Number(roomData.numberOfRooms || roomData.capacity || 1);
      
      const overlapQuery = () => supabaseAdmin!.from('bookings')
        .select('checkIn, checkOut, roomCount')
        .eq('hotelId', payload.hotelId)
        .in('status', ['pending', 'confirmed', 'checked-in']);
      let overlap = await overlapQuery().or('roomId.eq.' + payload.roomId + ',roomTypeId.eq.' + payload.roomId);
      // Some schemas have only roomId. Retry only for an undefined column.
      if (overlap.error?.code === '42703') overlap = await overlapQuery().eq('roomId', payload.roomId);
      if (overlap.error) throw overlap.error;
      const overlappingBookings = overlap.data;
      let occupiedCount = 0;
      (overlappingBookings || []).forEach((b: any) => {
        if (!b.checkIn || !b.checkOut) return;
        
        // Separate the Date creation from the setHours mutation to keep them as Date objects
        const bIn = new Date(b.checkIn);
        bIn.setHours(0,0,0,0);
        
        const bOut = new Date(b.checkOut);
        bOut.setHours(0,0,0,0);
        
        // If dates overlap the requested window
        if (bIn.getTime() < reqOut.getTime() && bOut.getTime() > reqIn.getTime()) {
          occupiedCount += Number(b.roomCount || 1);
        }
      });

      if (occupiedCount + requestedRooms > totalUnits) {
        return NextResponse.json({ error: 'This room is now fully booked for these dates. Please try another.' }, { status: 409 });
      }
    }

    payload.status = payload.status || 'pending';
    payload.createdAt = new Date().toISOString();
    payload.updatedAt = new Date().toISOString();

    const { data, error } = await supabaseAdmin
      .from(table)
      .insert([payload])
      .select()
      .single();

    if (error) {
      // 3. UNIQUE CONSTRAINT HANDLING (Idempotency mapping caught a retry)
      if (error.code === '23505') { 
        return NextResponse.json({ error: 'Duplicate booking request detected. Please wait.' }, { status: 409 });
      }
      throw error;
    }
    return NextResponse.json({ success: true, booking: data }, { status: 201 });

  } catch (error: any) {
    console.error('Bookings POST Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// =========================================================
// PATCH: UPDATE STATUS OR PAYMENT (Strictly Secured)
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
    const body = await request.json();
    const { id, _id, bookingId, hotelId, type, ...updatePayload } = body;
    const targetId = id || _id || bookingId;

    if (!targetId || !hotelId) return denied(400);
    const manager = actor.admin || await hotelOwner(uid, hotelId);
    if (type === 'food_orders') return manager ? denied(405) : denied();
    const table = 'bookings';
    if (!manager) {
      // Customer cancellation is a single-field operation.
      if (updatePayload.status !== 'cancelled' || Object.keys(updatePayload).length !== 1) return denied();
    }
    if ('userId' in updatePayload || 'hotel_id' in updatePayload || 'user_id' in updatePayload) return denied();
    const current = await supabaseAdmin.from(table).select('userId,status,checkIn,checkOut')
      .eq('_id', targetId).eq('hotelId', hotelId).maybeSingle();
    if (current.error || !current.data || (!manager && current.data.userId !== uid)) return denied();
    if ('roomTypeId' in updatePayload && updatePayload.roomTypeId !== updatePayload.roomId) return denied();
    if (updatePayload.roomId && (await record('rooms', updatePayload.roomId))?.hotelId !== hotelId) return denied();
    if (updatePayload.physicalRoomId &&
        (await record('physical_rooms', updatePayload.physicalRoomId))?.hotelId !== hotelId) return denied();
    // 🔥 FIX #5: Server-side double-booking guard for physical-room assignment.
    if (updatePayload.physicalRoomId) {
      const currentBooking = current.data;

      if (currentBooking?.checkIn && currentBooking?.checkOut) {
        const reqIn = new Date(currentBooking.checkIn).setHours(0, 0, 0, 0);
        const reqOut = new Date(currentBooking.checkOut).setHours(0, 0, 0, 0);

        const { data: conflictCandidates } = await supabaseAdmin
          .from('bookings')
          .select('_id, checkIn, checkOut, status')
          .eq('hotelId', hotelId)
          .eq('physicalRoomId', updatePayload.physicalRoomId)
          .in('status', ['pending', 'confirmed', 'checked-in']);

        const hasConflict = (conflictCandidates || []).some((b: any) => {
          if (b._id === targetId) return false;
          if (!b.checkIn || !b.checkOut) return false;
          const bIn = new Date(b.checkIn).setHours(0, 0, 0, 0);
          const bOut = new Date(b.checkOut).setHours(0, 0, 0, 0);
          return bIn < reqOut && bOut > reqIn;
        });

        if (hasConflict) {
          return NextResponse.json({ error: 'This physical room is already booked for the selected dates.' }, { status: 409 });
        }
      }
    }

    // --- STATE MACHINE ENFORCEMENT ---
    if (updatePayload.status) {
      const existingRecord = current.data;
        
      if (existingRecord) {
        const currentStatus = existingRecord.status;
        const newStatus = updatePayload.status;
        
        // Prevent transitioning OUT of terminal states to protect database integrity
        if ((currentStatus === 'cancelled' || currentStatus === 'completed' || currentStatus === 'checked-out') && currentStatus !== newStatus) {
          return NextResponse.json({ error: `Illegal transition: Cannot change booking status from '${currentStatus}' to '${newStatus}'.` }, { status: 400 });
        }
      }
    }

    updatePayload.updatedAt = new Date().toISOString();

    let change = supabaseAdmin.from(table).update(updatePayload)
      .eq('_id', targetId).eq('hotelId', hotelId).eq('status', current.data.status);
    if (!manager) change = change.eq('userId', uid);
    const { data, error } = await change.select('_id').maybeSingle();
    if (error) throw error;
    if (!data) return denied();
    return NextResponse.json({ success: true, message: 'Record updated successfully' });

  } catch (error: any) {
    console.error('Bookings PATCH Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// =========================================================
// DELETE: REMOVE BOOKING (Strictly Secured)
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
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') || searchParams.get('_id');
    const hotelId = searchParams.get('hotelId');
    const type = searchParams.get('type') || 'bookings';

    if (!id || !hotelId) return denied(400);
    if (!actor.admin && !await hotelOwner(uid, hotelId)) return denied();
    if (type === 'food_orders') return denied(405);
    const table = 'bookings';
    const { data, error } = await supabaseAdmin.from(table).delete()
      .eq('_id', id).eq('hotelId', hotelId).select('_id').maybeSingle();
    if (error) throw error;
    if (!data) return denied();
    return NextResponse.json({ success: true, message: 'Record permanently deleted' });

  } catch (error: any) {
    console.error('Bookings DELETE Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
