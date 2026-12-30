import { adminAuth } from '@/app/lib/firebase-admin';

export async function actorFor(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  try {
    const identity = await adminAuth.verifyIdToken(token, true);
    const user = await adminAuth.getUser(identity.uid);
    if (user.disabled) return null;
    const claims = user.customClaims;
    const admin = claims?.admin === true || claims?.role === 'admin' || claims?.role === 'sadmin';
    return { uid: identity.uid, name: identity.name, admin, superAdmin: claims?.role === 'sadmin' };
  } catch {
    return null;
  }
}

export function denied(status = 403) {
  return Response.json({ error: status === 401 ? 'Sign in required.' : 'Forbidden.' }, { status });
}
