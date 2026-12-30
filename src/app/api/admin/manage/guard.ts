import { actorFor } from '@/app/api/actor';
import { supabaseAdmin } from "@/app/lib/supabase";

type Database = NonNullable<typeof supabaseAdmin>;

export function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function adminOnly(handler: (db: Database, request: Request) => Promise<Response>) {
  return async (request: Request) => {
    const actor = await actorFor(request);
    if (!actor) return reply({ error: "Sign in to continue." }, 401);
    if (!actor.admin) return reply({ error: "Administrator access required." }, 403);
    try {
      if (!supabaseAdmin) return reply({ error: "Reporting service unavailable." }, 503);
      return await handler(supabaseAdmin, request);
    } catch {
      return reply({ error: "The request could not be completed." }, 500);
    }
  };
}

export async function count(db: Database, table: "app_events" | "visits" | "redirects",
  event?: string, adId?: string | number) {
  let query = db.from(table).select("*", { count: "exact", head: true });
  if (adId !== undefined) query = query.eq("ad_id", adId);
  if (event) query = query.eq("event_type", event);
  const result = await query;
  if (result.error || result.count == null) throw Error("Count unavailable");
  return result.count;
}
