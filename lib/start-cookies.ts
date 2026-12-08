import {
  ANON_ID_COOKIE,
  ATTRIBUTION_COOKIE,
  URL_ATTRIBUTION_KEYS,
  DEFAULT_ANGLE,
  INTERNAL_SOURCES,
  parseAngle,
  sanitizeAnonId,
  sanitizeAttribution,
  type Attribution,
} from '@/lib/funnel-shared'
import { PRICE_VARIANT_COOKIE, parsePriceVariant, priceSplitEnabled, randomPriceVariant, type PriceVariant } from '@/lib/pricing'

export interface StartCookies {
  anonId: string
  attribution: Attribution & { angle: string }
  variant: PriceVariant
}

/** The sales pages + blog: attribution cookies on every request (middleware). */
const SALES_PAGES = ['/start', '/proposal', '/go/brief', '/check']

/** Signed-in app, APIs and auth plumbing: never a landing page. */
const APP_PREFIXES = ['/api/', '/auth/', '/project/', '/projects', '/account', '/onboarding', '/guest']

export function isSalesPath(path: string): boolean {
  return SALES_PAGES.includes(path) || path === '/blog' || path.startsWith('/blog/')
}

/** Public pages a visitor can land on from outside: everything but the app itself. */
export function isLandingPath(path: string): boolean {
  if (isSalesPath(path)) return true
  if (/\.[a-z0-9]+$/i.test(path)) return false // robots.txt, sitemap.xml, llms.txt…
  return !APP_PREFIXES.some(p => path === p.replace(/\/$/, '') || path.startsWith(p))
}

/**
 * External referrer as a bare host ("google.com"), or undefined for our own
 * pages, missing or malformed headers. Host only: paths can carry personal data.
 */
export function referrerHost(referer: string | null | undefined, ownHost: string): string | undefined {
  if (!referer) return undefined
  try {
    const host = new URL(referer).hostname.toLowerCase().replace(/^www\./, '')
    const own = ownHost.toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '')
    return host && host !== own ? host.slice(0, 100) : undefined
  } catch {
    return undefined
  }
}

/**
 * The sales page's first-party cookies (Prompt 3 contract), from the URL and
 * whatever the visitor already has:
 * - anon id: kept if valid, else a new one;
 * - attribution: from ?a= and utm_* when the URL carries any, else the existing
 *   cookie (a later visit without params doesn't wipe the original source);
 *   the visit's referrer + landing path go with a new source, or fill in a
 *   first visit with no params (organic / referral / direct);
 * - price variant: ?p=A|B (preview/local only — ignored on production, so a
 *   shared link can't pick the price), else the existing cookie, else 50/50.
 *   With the split off (PRICE_SPLIT_ENABLED), ?p= is ignored and new visitors
 *   get A; an existing B cookie is kept but priced as A (see effectiveVariant).
 */
export function startCookies(
  search: URLSearchParams,
  existing: { anonId?: string; attribution?: string; variant?: string; referrer?: string; landingPath?: string },
  {
    random = Math.random,
    newId = () => crypto.randomUUID(),
    allowVariantParam = process.env.VERCEL_ENV !== 'production',
    splitEnabled = priceSplitEnabled(),
  } = {}
): StartCookies {
  const anonId = sanitizeAnonId(existing.anonId) ?? newId()

  const fromUrl = search.has('a') || URL_ATTRIBUTION_KEYS.some(k => k !== 'angle' && search.has(k))
  const kept = sanitizeAttribution(existing.attribution)
  const firstVisit = Object.keys(kept).length === 0
  const context = sanitizeAttribution({ referrer: existing.referrer, landing_path: existing.landingPath })
  // A click from our own blog or check keeps the original source (Threads, Google…);
  // only the angle follows the page they clicked from.
  const internalHop = fromUrl && !!kept.utm_source
    && (INTERNAL_SOURCES as readonly string[]).includes(search.get('utm_source') ?? '')
  const raw: Attribution = fromUrl && !internalHop
    ? { ...sanitizeAttribution(Object.fromEntries(URL_ATTRIBUTION_KEYS.map(k => [k, search.get(k) ?? undefined]))), ...context }
    : firstVisit ? context : kept
  const attribution = { ...raw, angle: parseAngle(fromUrl ? search.get('a') : raw.angle) ?? DEFAULT_ANGLE }

  const fromParam = allowVariantParam && splitEnabled ? parsePriceVariant(search.get('p')) : null
  const variant = fromParam ?? parsePriceVariant(existing.variant) ?? randomPriceVariant(random, splitEnabled)

  return { anonId, attribution, variant }
}

const DAY = 60 * 60 * 24

/** Cookie writes for a StartCookies result (readable by the server on later requests). */
export function startCookieWrites({ anonId, attribution, variant }: StartCookies) {
  const base = { path: '/', sameSite: 'lax' as const, httpOnly: true, secure: process.env.NODE_ENV === 'production' }
  return [
    { name: ANON_ID_COOKIE, value: anonId, options: { ...base, maxAge: 365 * DAY } },
    { name: ATTRIBUTION_COOKIE, value: JSON.stringify(attribution), options: { ...base, maxAge: 90 * DAY } },
    { name: PRICE_VARIANT_COOKIE, value: variant, options: { ...base, maxAge: 90 * DAY } },
  ]
}
