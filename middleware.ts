import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { isLandingPath, isSalesPath, referrerHost, startCookies, startCookieWrites } from '@/lib/start-cookies'
import { ANON_ID_COOKIE, ATTRIBUTION_COOKIE, sanitizeAttribution } from '@/lib/funnel-shared'
import { PRICE_VARIANT_COOKIE } from '@/lib/pricing'
import { ANALYTICS_OFF_COOKIE, analyticsOffCookieOptions } from '@/lib/consent'

export async function middleware(request: NextRequest) {
  // Any page people can land on from outside (home, sales pages, the check, blog,
  // login…): set the anon id / attribution / price-variant cookies so signup and
  // the funnel credit the source. Written to the request too, so the page renders
  // with them on the very first visit.
  const path = request.nextUrl.pathname
  const writes = isLandingRequest(request)
    ? startCookieWrites(startCookies(landingParams(request), {
        anonId: request.cookies.get(ANON_ID_COOKIE)?.value,
        attribution: request.cookies.get(ATTRIBUTION_COOKIE)?.value,
        variant: request.cookies.get(PRICE_VARIANT_COOKIE)?.value,
        referrer: referrerHost(request.headers.get('referer'), request.nextUrl.host),
        landingPath: path,
      }))
    : []
  for (const { name, value } of writes) request.cookies.set(name, value)

  const response = await updateSession(request)
  for (const { name, value, options } of writes) response.cookies.set(name, value, options)

  // Test visits (utm_source=test in the URL or the stored attribution): no
  // conversion events from this browser. Set on this response, so it already
  // applies to the page being loaded.
  if (!request.cookies.get(ANALYTICS_OFF_COOKIE) && isTestVisit(request)) {
    response.cookies.set(ANALYTICS_OFF_COOKIE, '1', analyticsOffCookieOptions())
  }
  return response
}

/**
 * Sales pages on any request; other public pages on a plain page load only
 * (not prefetches or server actions), so the referrer is the real one.
 */
function isLandingRequest(request: NextRequest): boolean {
  const path = request.nextUrl.pathname
  if (isSalesPath(path)) return true
  if (request.method !== 'GET' || request.headers.get('next-router-prefetch') || request.headers.get('rsc')) return false
  return isLandingPath(path)
}

/**
 * /proposal and /go/brief have a fixed angle (`proposal`, `direct`).
 * Stamped only when this visit carries a source (utm_*) or there's no attribution
 * yet, so a plain revisit doesn't wipe the original source.
 */
const FIXED_ANGLES: Record<string, string> = { '/proposal': 'proposal', '/go/brief': 'direct' }

function landingParams(request: NextRequest): URLSearchParams {
  const params = new URLSearchParams(request.nextUrl.searchParams)
  const angle = FIXED_ANGLES[request.nextUrl.pathname]
  if (!angle || params.has('a')) return params
  const hasUtm = Array.from(params.keys()).some(k => k.startsWith('utm_'))
  if (hasUtm || !request.cookies.get(ATTRIBUTION_COOKIE)) params.set('a', angle)
  return params
}

function isTestVisit(request: NextRequest): boolean {
  if (request.nextUrl.searchParams.get('utm_source')?.toLowerCase() === 'test') return true
  return sanitizeAttribution(request.cookies.get(ATTRIBUTION_COOKIE)?.value).utm_source?.toLowerCase() === 'test'
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
