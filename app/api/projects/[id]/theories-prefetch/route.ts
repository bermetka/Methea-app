import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { memberOnlyRedirect } from '@/lib/guest'
import { suggestTheories } from '@/lib/prompts/theories'
import { cacheFitResult, cachedFitResult, suggestionsKey } from '@/lib/theory-suggestions'
import { trackEvent } from '@/lib/funnel'
import type { Project, Theory } from '@/types/database'

// One Claude call (theory fit check + suggestions) — allow up to 60s like the theories page.
export const maxDuration = 60

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Called by the "question refined" screen as soon as it shows: makes the theory
 * suggestions while the student reads their refined question, and caches them in
 * research_context, so the theories page opens without waiting on Claude.
 * Same access rules as the theories page (members, and guests who gave an email).
 * Does nothing when the suggestions are already cached or a selection exists.
 */
export async function POST(_request: Request, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) return NextResponse.json({ status: 'invalid' }, { status: 400 })

  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ status: 'unauthorized' }, { status: 401 })
  if (memberOnlyRedirect(user)) return NextResponse.json({ status: 'skipped' })

  const { data: project } = await supabase
    .from('projects')
    .select('research_context')
    .eq('id', params.id)
    .eq('user_id', user.id)
    .single()
  const ctx = (project as Pick<Project, 'research_context'> | null)?.research_context
  if (!ctx?.brief || !ctx.socratic_gate_1?.completed) return NextResponse.json({ status: 'skipped' })
  if (ctx.theories?.selected_ids?.length || cachedFitResult(ctx)) return NextResponse.json({ status: 'cached' })

  const { data: allTheories } = await supabase.from('theories').select('*').order('name')
  if (!allTheories?.length) return NextResponse.json({ status: 'skipped' })

  const t0 = Date.now()
  try {
    const result = await suggestTheories(ctx, allTheories as Theory[])
    await cacheFitResult(params.id, result, suggestionsKey(ctx), supabase)
    console.log(`[theories-prefetch] project ${params.id} claude_ms=${Date.now() - t0}`)
    return NextResponse.json({ status: 'ready' })
  } catch (err) {
    // The theories page will try again (and show its retry screen if it fails too).
    console.error(`[theories-prefetch] suggestTheories failed for project ${params.id}:`, err)
    await trackEvent('theories_error', { props: { stage: 'prefetch', ms: Date.now() - t0 } })
    return NextResponse.json({ status: 'error' }, { status: 502 })
  }
}
