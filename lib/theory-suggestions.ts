import type { SupabaseClient } from '@supabase/supabase-js'
import { updateResearchContext } from '@/lib/research-context'
import { refineSource } from '@/lib/prompts/refine'
import type { ResearchContext, TheoryFitResult } from '@/types/database'

/**
 * What the cached theory suggestions were made for: the question Claude saw and
 * the Gate 1 answers behind it. A cache with another key is stale (the student
 * changed their answers before picking any theory, so nothing was marked outdated).
 */
export function suggestionsKey(ctx: ResearchContext): string {
  const gate1 = ctx.socratic_gate_1
  return JSON.stringify({
    q: gate1?.refined?.question ?? ctx.brief?.research_question ?? '',
    s: refineSource(gate1?.responses, gate1?.context_note),
  })
}

/**
 * The cached fit check + suggestions, when still valid for this context; else null.
 * `fits` is the presence check: an empty suggestions array is a valid (no-fit) result.
 * Caches saved with a selection before keys existed have no key and stay valid; for
 * those, an upstream change marks 'theories' outdated instead.
 */
export function cachedFitResult(ctx: ResearchContext): TheoryFitResult | null {
  const t = ctx.theories
  if (!t || t.fits === undefined) return null
  if ((ctx.outdated_blocks ?? []).includes('theories')) return null
  if (t.suggestions_key !== undefined && t.suggestions_key !== suggestionsKey(ctx)) return null
  return {
    fits: t.fits,
    reason: t.fit_reason ?? '',
    theories: t.suggestions ?? [],
    suggested_custom_theories: t.suggested_custom_theories ?? [],
  }
}

/**
 * Store freshly generated suggestions so the theories page (or a refresh of it)
 * doesn't call Claude again. Reads the project fresh first and writes nothing once
 * the student has saved a selection (saving stores the suggestions it was made from)
 * or when the same suggestions are already cached. Never throws: caching is an
 * optimisation and must not break the page.
 */
export async function cacheFitResult(
  projectId: string,
  result: TheoryFitResult,
  key: string,
  supabase: SupabaseClient
): Promise<boolean> {
  try {
    const { data: fresh } = await supabase
      .from('projects')
      .select('research_context')
      .eq('id', projectId)
      .single()
    const ctx = fresh?.research_context as ResearchContext | undefined
    if (!ctx) return false
    const theories = ctx.theories
    if (theories?.selected_ids?.length) return false
    if (theories?.fits !== undefined && theories.suggestions_key === key) return false

    await updateResearchContext(
      projectId,
      'theory_suggestions',
      {
        theories: {
          ...(theories ?? { selected_ids: [], reading_list_items: [] }),
          suggestions: result.theories,
          fits: result.fits,
          fit_reason: result.reason,
          suggested_custom_theories: result.suggested_custom_theories,
          suggestions_key: key,
        },
      },
      supabase
    )
    return true
  } catch (err) {
    console.error(`[theories] caching suggestions failed for project ${projectId}:`, err)
    return false
  }
}
