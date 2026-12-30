import { adminOnly, count, reply } from "../guard";

export const GET = adminOnly(async db => {
  const [visits, redirects, installs, firstLaunches, signups, purchases] = await Promise.all([
    count(db, "visits"), count(db, "redirects"), count(db, "app_events", "install"),
    count(db, "app_events", "first_launch"), count(db, "app_events", "signup"),
    count(db, "app_events", "purchase"),
  ]);
  return reply({ visits, redirects, installs, firstLaunches, signups, purchases });
});
