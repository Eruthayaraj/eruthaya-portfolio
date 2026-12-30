/** Client-side constants shared by the public site and the admin page. */

export const API = {
  photo: '/api/photo',
  login: '/api/admin/login',
  logout: '/api/admin/logout',
  adminSettings: '/api/admin/settings',
  adminPhoto: '/api/admin/photo',
  adminContent: '/api/admin/content',
  certImage: '/api/cert-image/',
  adminCertImages: '/api/admin/cert-images',
} as const;

export const ARN_TEXT = {
  empty: 'ARN: to be updated',
  registeredPrefix: 'AMFI-registered Mutual Fund Distributor · ARN-',
} as const;

export const CERT_IMAGES = {
  max: 6,
  captionMax: 120,
  maxEdge: 1600,
  jpegQuality: 0.86,
  sourceMaxBytes: 25 * 1024 * 1024,
} as const;

export interface Bounds {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly initial: number;
}

export const SIP_BOUNDS = {
  monthly: { min: 500, max: 100_000, step: 500, initial: 5_000 },
  years: { min: 1, max: 30, step: 1, initial: 10 },
  rate: { min: 1, max: 20, step: 0.5, initial: 10 },
} as const satisfies Record<string, Bounds>;

export const CURRENCY_LOCALE = 'en-IN';
export const MONTHS_PER_YEAR = 12;
export const PERCENT = 100;

export const MEDIA = {
  reducedMotion: '(prefers-reduced-motion: reduce)',
  narrow: '(max-width: 52rem)',
} as const;

export const SELECTORS = {
  sceneHost: '[data-scene]',
  assetSection: '#asset-classes',
  passage: '[data-cluster]',
  reveal: '[data-reveal]',
  header: '[data-header]',
  sip: '[data-sip]',
  float: '[data-float]',
  certImage: 'a[data-cert-image]',
  /** The floating button stays away while any of these is on screen. */
  floatBlockers: '.hero__actions, [data-sip], #contact, .site-footer',
} as const;

export const CLASSES = {
  js: 'js',
  has3d: 'has-3d',
  revealed: 'is-in',
  active: 'is-active',
  scrolled: 'is-scrolled',
  shown: 'is-shown',
} as const;

export const SCENE = {
  maxPixelRatio: 1.75,
  pillarsDefault: 1_400,
  pillarsLowPower: 600,
  lowPowerCores: 4,
  lowPowerMemoryGb: 4,
  clusterCount: 3,
  idleTimeoutMs: 1_500,
} as const;

export const SCROLL = {
  revealThreshold: 0.18,
  /** Canvas strength while reading sections between the hero and the asset classes. */
  restingOpacity: 0.28,
  headerSolidAfterPx: 24,
} as const;
