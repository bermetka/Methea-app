import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { trackEvent } from '@/lib/funnel'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The "question refined" screen's button on to theories was clicked. Sent with
 * navigator.sendBeacon, so it still arrives when the click navigates away.
 * Together with theories_view it tells "didn't click" from "clicked, page never showed".
 */
export async function POST(_request: Request, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) return new NextResponse(null, { status: 400 })
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return new NextResponse(null, { status: 401 })
  await trackEvent('theories_cta', { props: { guest: !!user.is_anonymous }, once: params.id })
  return new NextResponse(null, { status: 204 })
}
