import { randomInt } from "node:crypto";
import { adminOnly, count, reply } from "../guard";

export const GET = adminOnly(async db => {
  const { data, error } = await db.from("ads").select("id, name, tracking_code")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows = [];
  // Bound concurrent count queries even when there are many campaigns.
  for (let i = 0; i < data.length; i += 4) {
    rows.push(...await Promise.all(data.slice(i, i + 4).map(async ad => {
      const [visits, redirects, launches, signups, purchases] = await Promise.all([
        count(db, "visits", undefined, ad.id), count(db, "redirects", undefined, ad.id),
        count(db, "app_events", "first_launch", ad.id), count(db, "app_events", "signup", ad.id),
        count(db, "app_events", "purchase", ad.id),
      ]);
      const cvr = (visits ? launches / visits * 100 : 0).toFixed(1) + "%";
      return { ...ad, visits, redirects, launches, signups, purchases, cvr };
    })));
  }
  return reply(rows);
});

export const POST = adminOnly(async (db, request) => {
  const body = await request.json().catch(() => null);
  const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
  const name = text(body?.name);
  const campaignId = text(body?.campaign_id);
  const destination = text(body?.destination_url);
  const platform = text(body?.platform);
  const facebookId = text(body?.facebook_ad_id);
  if (!name || name.length > 255 || !campaignId || campaignId.length > 128 ||
      !["all", "android", "ios", "web"].includes(platform) || facebookId.length > 128 ||
      destination.length > 2048 || !URL.canParse(destination) ||
      !["http:", "https:"].includes(new URL(destination).protocol)) {
    return reply({ error: "Check the ad name, campaign, platform and destination URL." }, 400);
  }
  const campaign = await db.from("campaigns").select("id").eq("id", campaignId).maybeSingle();
  if (campaign.error) throw campaign.error;
  if (!campaign.data) return reply({ error: "Choose an existing campaign." }, 400);

  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const tracking_code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
  const { error } = await db.from("ads").insert({
    name, campaign_id: campaign.data.id, destination_url: destination, platform,
    facebook_ad_id: facebookId || null, tracking_code,
  });
  if (error) throw error;
  return reply({ tracking_code }, 201);
});
