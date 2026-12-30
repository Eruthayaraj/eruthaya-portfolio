/** Server-side constants. Nothing in server/ or functions/ hard-codes these values. */

export const KV_KEYS = {
  settings: 'settings',
  photo: 'photo',
  content: 'content',
  certImages: 'cert-images',
  certImagePrefix: 'cert-image:',
  loginFailPrefix: 'login-fail:',
} as const;

export const DEFAULT_SETTINGS = {
  arn: '',
  email: 'eruthayaraj1100@gmail.com',
  phone: '+91 90252 09068',
  whatsapp: '+91 90252 09068',
} as const;

export const PATTERNS = {
  arn: /^[0-9]{0,10}$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  phone: /^[+0-9 ()-]{7,20}$/,
  /** Empty is allowed: it removes every WhatsApp link. */
  whatsapp: /^[+0-9 ()-]{0,20}$/,
} as const;

export const EMAIL_MAX_LENGTH = 254;

export const WHATSAPP_DIGITS = { min: 8, max: 15 } as const;
export const WHATSAPP_BASE_URL = 'https://wa.me/';
export const WHATSAPP_MESSAGE = "Hi Eruthaya, I'd like to know more about mutual funds.";

/** Served from public/. Social apps need the absolute form, which depends on the domain. */
export const LINK_PREVIEW_IMAGE_PATH = '/og-image.png';

export const SESSION_COOKIE = '__Host-session';
export const SESSION_TTL_SECONDS = 2 * 60 * 60;
export const SESSION_NONCE_BYTES = 16;

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_SECONDS = 900;

export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const JSON_MAX_BYTES = 4 * 1024;
export const PHOTO_CACHE_CONTROL = 'public, max-age=300';

export const CERT_IMAGE_ID_BYTES = 8;
export const CERT_IMAGE_ID_PATTERN = /^[a-f0-9]{16}$/;
/** Room for the form fields sent along with a certificate image. */
export const CERT_UPLOAD_OVERHEAD_BYTES = 16 * 1024;
/** Most removed ids one save may carry. */
export const CERT_REMOVED_MAX = 50;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const LOGIN_PATH = '/api/admin/login';
export const SAFE_METHODS: readonly string[] = ['GET', 'HEAD', 'OPTIONS'];

export const STATUS = {
  ok: 200,
  created: 201,
  noContent: 204,
  badRequest: 400,
  unauthorized: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  tooLarge: 413,
  unsupportedType: 415,
  tooMany: 429,
} as const;

/** `_headers` does not reach Function responses; a test keeps the two copies equal. */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Frame-Options': 'DENY',
};

export const PAGE_HEADERS: Readonly<Record<string, string>> = {
  ...SECURITY_HEADERS,
  'Cache-Control': 'no-cache',
};
