/**
 * TypeScript types derived from the Supabase schema.
 * Keep in sync with supabase/schema.sql.
 */

export type ResearchType = 'exploratory' | 'explanatory' | 'descriptive'
export type ProjectStatus = 'active' | 'archived'

export interface ClarificationQuestion {
  id: string
  prompt: string
  options: { value: string; title: string; description: string }[]
  /** Several answers can be true at once (Gate 1 q3, access): checkboxes, answer is a string[]. */
  multi?: boolean
}

/** One Gate 1 answer: an option value, or several for a multi question. Old projects only have strings. */
export type Gate1Answer = string | string[]

/** The question after Gate 1 — shown before/after on the "question refined" screen. */
export interface RefinedQuestion {
  question: string
  changes: string[]       // 2-3 short lines: what got narrower and why
  source: string          // the Gate 1 answers + note it was made from; regenerated when they change
}

export interface BriefExtraction {
  topic: string
  research_question: string
  research_type: ResearchType
  constraints: string[]
  degree_level: string
  discipline: string
  reading_list_raw?: string
  /** What the student typed, word for word — the "before" on the question-refined screen. */
  input_topic?: string
}

export interface TheorySuggestion {
  theory_id: string
  why_it_fits: string
  fit_score: number
}

// Result of the theory-fit check that gates theory suggestion. The library is curated
// for social-science research (see suggestTheories) — when a topic genuinely has no
// social/behavioural angle (e.g. a pure NLP/tokenization study), `fits` is false and
// `theories` stays empty. `suggested_custom_theories` are bare NAMES only (never authors,
// years, or citations — that would violate the no-hallucinated-citation rule) the student
// can look up and add themselves via the existing bring-your-own flow.
export interface TheoryFitResult {
  fits: boolean
  reason: string
  theories: TheorySuggestion[]
  suggested_custom_theories: string[]
}

// A theory a student added themselves (bring-your-own). Stored per-project inside
// research_context.theories.custom_theories — NEVER written to the global `theories`
// table, so the AI suggestion pool stays curated. Its OpenAlex verification result is
// stored here so the chip is stable and we don't re-hit OpenAlex on every render.
export interface CustomTheory {
  id: string                 // "custom:<uuid>"
  name: string
  author: string
  year: number | null
  summary: string
  concepts: string[]
  disciplines: string[]
  doi: string | null
  verification: 'doi_verified' | 'unverified'   // BYO is never 'classic_verified'
  added_by_user: true
  source_citation: string    // raw text/DOI the student pasted — shown, never as fact when unverified
}

export interface SocraticGate1Response {
  completed: boolean
  responses: Record<string, string>
}

export interface ReadingListItem {
  raw_ref: string
  matched_theory_id: string | null
  match_type: 'in_list' | 'beyond_list' | 'missed' | 'unverified'
  doi: string | null
}

export type CitationStatus = 'verified' | 'unverified' | 'outdated'

/** A work as found in OpenAlex or Crossref (bibliographic fields copied from the record). */
export interface VerifiedWork {
  openalex_id: string | null
  doi: string | null
  title: string
  year: number | null
  authors: string[]
  venue: string | null
  oa_url: string | null
  verified_in: 'openalex' | 'crossref'
}

/** One entry of the student's own reading list, as checked in Gate 2. */
export interface StudentListItem {
  id: string                                   // stable key within the list
  raw: string                                  // exactly what the student wrote
  parsed: { authors: string[]; year: number | null; title: string | null; doi: string | null }
  status: 'verified' | 'unverified'
  work: VerifiedWork | null
  /** Machine evidence: the work cites the theory's original or is a curated work for it. */
  theory_links: { theory_id: string; evidence: string }[]
  /** Abstract-based tags; every quote is checked to appear verbatim in the abstract. */
  concept_tags: { concept: string; quote: string }[]
  abstract_available: boolean
}

export interface StudentReadingList {
  items: StudentListItem[]
  checked_for: string                          // sorted selected theory ids the links were computed for
  checked_at: string
  truncated?: boolean                          // list was longer than the limit
}

export interface InterviewQuestion {
  id: string
  question: string
  concept: string
  theory_id: string
}

export interface FrameworkEdge {
  from: string
  to: string
  label: string
}

export interface FrameworkCitation {
  author: string
  year: number
  title: string
  doi?: string
}

// research_context is the central versioned JSON for a project.
// Every sprint reads from and writes to this object.
export interface CodedSegment {
  quote: string        // verbatim excerpt from transcript
  concept: string      // framework concept it maps to
  theory_id: string    // which theory the concept belongs to
  code_type: 'deductive' | 'inductive'  // deductive = from framework; inductive = emergent
  inductive_label?: string   // only for inductive codes
}

export interface AnalysisTheme {
  id: string
  label: string          // short theme name
  summary: string        // 1-2 sentence synthesis
  concepts: string[]     // which framework concepts feed this theme
  quotes: CodedSegment[] // supporting evidence
  frequency: number      // how many segments support it
  confirmed: boolean     // student confirmed in Gate 3
}

export interface ResearchContext {
  version: number
  /** Where the project started from, e.g. the /check result (pre-fills the brief). */
  seed?: { source: 'check'; topic: string; path: 'program' | 'applicant'; stage: string }
  brief?: BriefExtraction
  socratic_gate_1?: {
    completed: boolean
    responses: Record<string, Gate1Answer>
    questions?: ClarificationQuestion[]
    context_note?: string              // optional free-text nuance folded into downstream generation
    refined?: RefinedQuestion          // the sharpened question, made after the answers
  }
  /** Guest projects only: AI runs used per step (see GUEST_RUN_LIMIT). */
  guest_usage?: Record<string, number>
  theories?: {
    selected_ids: string[]
    reading_list_items: ReadingListItem[]
    custom_theories?: CustomTheory[]   // bring-your-own theories (per-project, off the global table)
    suggestions?: TheorySuggestion[]   // cached so re-entry keeps AI reasons without re-calling Claude
    fits?: boolean                              // cached fit-check verdict, see TheoryFitResult
    fit_reason?: string                         // one-sentence reason behind `fits`
    suggested_custom_theories?: string[]        // cached bare theory NAMES offered when fits === false
    suggestions_key?: string                     // what the cached suggestions were made for (lib/theory-suggestions.ts)
    student_list?: StudentReadingList            // the student's own reading list, checked in Gate 2
    read_marks?: string[]                        // work keys (OpenAlex id or DOI) the student marked as read
    search_terms?: string[]                      // 2–4 topic terms used to find recent works on her topic
  }
  socratic_gate_2?: {
    completed: boolean
    theory_timeline_ok: boolean
  }
  framework?: {
    layout_preset: 'hierarchy' | 'hub-and-spoke' | 'linear'
    edges: FrameworkEdge[]
    narrative: string
    citations: FrameworkCitation[]
    citation_statuses: Record<string, 'doi_verified' | 'classic_verified' | 'unverified'>
    diagram_theory_key?: string  // sorted selected_ids the diagram (edges) was generated from
    preview_generated?: boolean  // narrative generated for an unpaid project: shown as a teaser only
    narrative_theory_key?: string // sorted selected_ids the narrative was generated from
  }
  free_diagram_refreshes?: number  // unpaid diagram regenerations after a theory change (soft cap)
  methodology?: {
    paradigm: string
    paradigm_why: string
    methodology: string
    methodology_why: string
    data_collection: string
    data_collection_why: string
    sample: string
    sample_why: string
    analysis_method: string
    analysis_method_why: string
    narrative: string
  }
  ethics_confirmed?: boolean
  // TODO(post-launch): dead since the Paddle paywall — nothing reads or writes it (the
  // incrementExportCount action was removed). Remove the field and clean up after launch.
  export_count?: number        // free tier: 1 scaffold export allowed (watermarked)
  interview_guide?: {
    questions: InterviewQuestion[]
  }
  findings?: {
    transcript_text: string
    coded_segments: CodedSegment[]
    themes: AnalysisTheme[]
    gate3_completed: boolean
  }
  outdated_blocks: string[]
  file_extraction_empty?: boolean
}

// --- DB row types ---

export interface Project {
  id: string
  user_id: string
  title: string
  status: ProjectStatus
  research_context: ResearchContext
  context_version: number
  paid_at: string | null
  paddle_transaction_id: string | null
  // Written only by the Paddle webhook (service role), at payment time.
  amount_paid: number | null          // minor units (details.totals.grand_total)
  currency: string | null
  paid_price_variant: PriceVariant | null
  discount_code: string | null
  created_at: string
  updated_at: string
}

export type PriceVariant = 'A' | 'B'

export interface Profile {
  id: string                          // = auth.users.id
  price_variant: PriceVariant         // set once at signup, never changed
  signup_source: Record<string, unknown>
  unlimited: boolean                  // comp flag: full access, no cap, no expiry (set by us, never by the user)
  created_at: string
}

export interface Theory {
  id: string
  name: string
  author: string
  year: number
  summary: string
  concepts: string[]
  disciplines: string[]
  doi: string | null
  openalex_id: string | null
  created_at: string
}

export interface ResearchContextVersion {
  id: string
  project_id: string
  version: number
  context_snapshot: ResearchContext
  changed_block: string
  created_at: string
}
