import { supabaseAdmin as db } from '@/app/lib/supabase';

// Use a single canonical row for both permission checks and subsequent writes.
export async function record(table: 'property' | 'hotels' | 'tenants' | 'agents' | 'rooms' | 'physical_rooms', id: unknown) {
  if (!db || typeof id !== 'string' || !id.trim()) return null;
  const primary = await db.from(table).select('*').eq('_id', id).maybeSingle();
  if (primary.error) return null;
  if (primary.data) return primary.data;
  const legacy = await db.from(table).select('*').eq('id', id).maybeSingle();
  return legacy.error ? null : legacy.data;
}

export async function businessRole(uid: string): Promise<string | null> {
  const result = await db?.from('users').select('role').eq('_id', uid).maybeSingle();
  const role = result?.data?.role;
  return role === 'reagent' || role === 'hoadmin' ? role : null;
}

// Broker and agency profile labels share the same real estate role.
export async function isAgent(uid: string) {
  return await businessRole(uid) === 'reagent';
}

export async function hotelOwner(uid: string, hotelId: string) {
  const hotel = await record('hotels', hotelId);
  return hotel && (hotel.hotelAdminId === uid || hotel.ownerId === uid) && await businessRole(uid) === 'hoadmin';
}
