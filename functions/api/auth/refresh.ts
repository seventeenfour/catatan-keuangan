import {
  buildSessionCookie,
  clearSessionCookie,
  COOKIE_MAX_AGE_SECONDS,
  COOKIE_NAME,
  decryptToken,
  encryptToken,
  getCookie,
  jsonResponse,
  validateOrigin,
  type Env,
} from './_crypto';

interface GoogleRefreshSuccess {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
}

interface GoogleRefreshError {
  error?: string;
  error_description?: string;
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  }

  const originCheck = validateOrigin(request);
  if (!originCheck.ok) {
    return jsonResponse({ error: 'forbidden_origin' }, 403);
  }

  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.SESSION_SECRET) {
    return jsonResponse({ error: 'server_misconfigured' }, 500);
  }

  const encryptedCookie = getCookie(request, COOKIE_NAME);
  if (!encryptedCookie) {
    return jsonResponse({ error: 'no_session' }, 401);
  }

  let refreshToken: string;
  try {
    refreshToken = await decryptToken(encryptedCookie, env.SESSION_SECRET);
  } catch {
    return jsonResponse(
      { error: 'invalid_session' },
      401,
      { 'Set-Cookie': clearSessionCookie(request) }
    );
  }

  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  let googleRes: Response;
  try {
    googleRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
  } catch {
    // Gangguan jaringan transien: jangan hapus cookie agar sesi tidak hilang.
    return jsonResponse({ error: 'upstream_network_error' }, 502);
  }

  const data = (await googleRes.json().catch(() => ({}))) as GoogleRefreshSuccess & GoogleRefreshError;

  if (!googleRes.ok || !data.access_token) {
    if (data.error === 'invalid_grant') {
      // Token dicabut atau kedaluwarsa permanen di sisi Google: bersihkan cookie.
      return jsonResponse(
        {
          error: 'invalid_grant',
          error_description: data.error_description ?? 'Refresh token sudah dicabut atau tidak valid.',
        },
        401,
        { 'Set-Cookie': clearSessionCookie(request) }
      );
    }

    return jsonResponse(
      {
        error: data.error ?? 'refresh_failed',
        error_description: data.error_description ?? 'Gagal memperbarui access token.',
      },
      googleRes.status >= 500 ? 502 : 400
    );
  }

  const activeRefreshToken = data.refresh_token ?? refreshToken;
  const extraHeaders: Record<string, string> = {};
  try {
    const rotatedCookie = await encryptToken(activeRefreshToken, env.SESSION_SECRET);
    extraHeaders['Set-Cookie'] = buildSessionCookie(rotatedCookie, request, COOKIE_MAX_AGE_SECONDS);
  } catch {
    // Tetap kembalikan access_token meskipun rotasi cookie gagal.
  }

  return jsonResponse(
    {
      access_token: data.access_token,
      expires_in: data.expires_in,
      scope: data.scope ?? '',
      token_type: data.token_type ?? 'Bearer',
    },
    200,
    extraHeaders
  );
};