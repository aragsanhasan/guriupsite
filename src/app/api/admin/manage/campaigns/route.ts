import { adminOnly, reply } from "../guard";

export const GET = adminOnly(async db => {
  const { data, error } = await db.from("campaigns").select("id, name");
  if (error) throw error;
  return reply(data);
});
