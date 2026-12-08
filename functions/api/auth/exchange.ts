import {
  buildSessionCookie,
  COOKIE_MAX_AGE_SECONDS,
  encryptToken,
  jsonResponse,
  validateOrigin,
  type Env,
} from './_crypto';

interface ExchangeBody {
  code?: unknown;
  code_verifier?: unknown;
}

interface GoogleTokenSuccess {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
}

interface GoogleTokenError {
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

  let body: ExchangeBody;
  try {
    body = (await request.json()) as ExchangeBody;
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const codeVerifier = typeof body.code_verifier === 'string' ? body.code_verifier.trim() : '';

  if (!code || !codeVerifier) {
    return jsonResponse({ error: 'missing_parameters' }, 400);
  }

  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    code,
    code_verifier: codeVerifier,
    grant_type: 'authorization_code',
    redirect_uri: originCheck.origin,
  });

  let googleRes: Response;
  try {
    googleRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
  } catch {
    return jsonResponse({ error: 'upstream_network_error' }, 502);
  }

  const data = (await googleRes.json().catch(() => ({}))) as GoogleTokenSuccess & GoogleTokenError;

  if (!googleRes.ok || !data.access_token) {
    return jsonResponse(
      {
        error: data.error ?? 'token_exchange_failed',
        error_description: data.error_description ?? 'Penukaran authorization code ditolak oleh Google.',
      },
      googleRes.status >= 500 ? 502 : 400
    );
  }

  const extraHeaders: Record<string, string> = {};
  if (data.refresh_token) {
    try {
      const encrypted = await encryptToken(data.refresh_token, env.SESSION_SECRET);
      extraHeaders['Set-Cookie'] = buildSessionCookie(encrypted, request, COOKIE_MAX_AGE_SECONDS);
    } catch {
      return jsonResponse({ error: 'encryption_failed' }, 500);
    }
  }

  return jsonResponse(
    {
      access_token: data.access_token,
      expires_in: data.expires_in,
      scope: data.scope ?? '',
      token_type: data.token_type ?? 'Bearer',
      persistent: Boolean(data.refresh_token),
    },
    200,
    extraHeaders
  );
};