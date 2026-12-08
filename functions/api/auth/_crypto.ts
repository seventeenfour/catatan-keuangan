export interface Env {
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  SESSION_SECRET: string;
}

export const COOKIE_NAME = 'ck_refresh_token';
export const COOKIE_MAX_AGE_SECONDS = 31536000; // 1 tahun

export const ALLOWED_ORIGINS = new Set<string>([
  'https://catatan-keuangan-aaw.pages.dev',
  'http://localhost:8788',
]);

const TOKEN_VERSION = 'v1';
const AAD_BYTES = new TextEncoder().encode('ck_refresh_token_v1');

function hexToBytes(hex: string): Uint8Array {
  const normalized = hex.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new Error('SESSION_SECRET harus berupa string hex sepanjang tepat 64 karakter (256-bit).');
  }
  const bytes = new Uint8Array(new ArrayBuffer(32));
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importAesKey(hexSecret: string): Promise<CryptoKey> {
  const rawKey = hexToBytes(hexSecret);
  return crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptToken(plaintext: string, hexSecret: string): Promise<string> {
  const key = await importAesKey(hexSecret);
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const encoded = new TextEncoder().encode(plaintext);

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: AAD_BYTES, tagLength: 128 },
    key,
    encoded
  );

  const cipherBytes = new Uint8Array(cipherBuffer);
  return `${TOKEN_VERSION}.${bytesToBase64Url(iv)}.${bytesToBase64Url(cipherBytes)}`;
}

export async function decryptToken(payload: string, hexSecret: string): Promise<string> {
  const parts = payload.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) {
    throw new Error('Format token terenkripsi tidak valid.');
  }

  const iv = base64UrlToBytes(parts[1]);
  const cipherBytes = base64UrlToBytes(parts[2]);

  if (iv.length !== 12 || cipherBytes.length < 16) {
    throw new Error('Panjang IV atau ciphertext tidak valid.');
  }

  const key = await importAesKey(hexSecret);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: AAD_BYTES, tagLength: 128 },
    key,
    cipherBytes
  );

  return new TextDecoder().decode(plainBuffer);
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;

  const pairs = header.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookie(value: string, request: Request, maxAge: number): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const attributes = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api/auth',
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) {
    attributes.push('Secure');
  }
  return attributes.join('; ');
}

export function clearSessionCookie(request: Request): string {
  return buildSessionCookie('', request, 0);
}

export function validateOrigin(request: Request): { ok: true; origin: string } | { ok: false } {
  const requestOrigin = new URL(request.url).origin;
  if (!ALLOWED_ORIGINS.has(requestOrigin)) {
    return { ok: false };
  }

  const originHeader = request.headers.get('Origin');
  if (originHeader && originHeader !== requestOrigin) {
    return { ok: false };
  }

  return { ok: true, origin: requestOrigin };
}

export function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    Pragma: 'no-cache',
    ...extraHeaders,
  });

  return new Response(JSON.stringify(body), { status, headers });
}