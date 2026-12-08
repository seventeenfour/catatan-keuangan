import {
  clearSessionCookie,
  COOKIE_NAME,
  decryptToken,
  getCookie,
  jsonResponse,
  validateOrigin,
  type Env,
} from './_crypto';

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  }

  const originCheck = validateOrigin(request);
  if (!originCheck.ok) {
    return jsonResponse({ error: 'forbidden_origin' }, 403);
  }

  const encryptedCookie = getCookie(request, COOKIE_NAME);
  let revokedUpstream = false;

  if (encryptedCookie && env.SESSION_SECRET) {
    try {
      const refreshToken = await decryptToken(encryptedCookie, env.SESSION_SECRET);
      const revokeRes = await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: refreshToken }).toString(),
      });
      revokedUpstream = revokeRes.ok;
    } catch {
      // Logout lokal tetap wajib berhasil walau token sudah rusak atau offline.
    }
  }

  return jsonResponse(
    { ok: true, revoked_upstream: revokedUpstream },
    200,
    { 'Set-Cookie': clearSessionCookie(request) }
  );
};