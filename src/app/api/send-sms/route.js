// Disabled. No application callers use this service.
export function POST() {
  return Response.json({ error: "SMS delivery is disabled." }, { status: 410 });
}
