import { describe, it, expect } from 'vitest'
import { cachedFitResult, suggestionsKey } from './theory-suggestions'
import type { ResearchContext } from '@/types/database'

const base = {
  version: 3,
  outdated_blocks: [],
  brief: { research_question: 'How do students use AI?' },
  socratic_gate_1: {
    completed: true,
    responses: { q1: 'interviews', q2: ['Kyrgyzstan'] },
    context_note: 'MA thesis',
    refined: { question: 'How do MA students in Bishkek use AI tools?', changes: [], source: '' },
  },
} as unknown as ResearchContext

const cache = (ctx: ResearchContext, extra: Record<string, unknown> = {}) =>
  ({
    ...ctx,
    theories: {
      selected_ids: [],
      reading_list_items: [],
      fits: true,
      fit_reason: 'Fits',
      suggestions: [{ theory_id: 't1', why_it_fits: 'because', fit_score: 5 }],
      suggested_custom_theories: [],
      suggestions_key: suggestionsKey(ctx),
      ...extra,
    },
  }) as ResearchContext

describe('suggestionsKey', () => {
  it('ignores the order of the answers', () => {
    const reordered = { ...base, socratic_gate_1: { ...base.socratic_gate_1!, responses: { q2: ['Kyrgyzstan'], q1: 'interviews' } } } as ResearchContext
    expect(suggestionsKey(reordered)).toBe(suggestionsKey(base))
  })

  it('changes with the answers, the note and the refined question', () => {
    const g1 = base.socratic_gate_1!
    const variants = [
      { ...g1, responses: { q1: 'survey' } },
      { ...g1, context_note: 'PhD' },
      { ...g1, refined: { ...g1.refined!, question: 'Another question' } },
    ]
    for (const v of variants) {
      expect(suggestionsKey({ ...base, socratic_gate_1: v } as ResearchContext)).not.toBe(suggestionsKey(base))
    }
  })
})

describe('cachedFitResult', () => {
  it('returns the cached suggestions for the same context', () => {
    expect(cachedFitResult(cache(base))).toEqual({
      fits: true,
      reason: 'Fits',
      theories: [{ theory_id: 't1', why_it_fits: 'because', fit_score: 5 }],
      suggested_custom_theories: [],
    })
  })

  it('keeps a cached no-fit verdict (empty suggestions)', () => {
    expect(cachedFitResult(cache(base, { fits: false, suggestions: [] }))?.fits).toBe(false)
  })

  it('is null with nothing cached', () => {
    expect(cachedFitResult(base)).toBeNull()
    expect(cachedFitResult(cache(base, { fits: undefined }))).toBeNull()
  })

  it('is null when the answers changed after caching', () => {
    const cached = cache(base)
    const changed = { ...cached, socratic_gate_1: { ...cached.socratic_gate_1!, context_note: 'changed' } } as ResearchContext
    expect(cachedFitResult(changed)).toBeNull()
  })

  it('is null when theories are marked outdated', () => {
    expect(cachedFitResult({ ...cache(base), outdated_blocks: ['theories'] } as ResearchContext)).toBeNull()
  })

  it('keeps an older cache saved with a selection (no key)', () => {
    expect(cachedFitResult(cache(base, { suggestions_key: undefined, selected_ids: ['t1'] }))).not.toBeNull()
  })
})
