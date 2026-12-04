// Landing-page FAQ and structured data (schema.org JSON-LD).
// One source for both the visible FAQ and the FAQPage markup, so what search
// engines and AI agents read is exactly what visitors see. Facts here must match
// app/terms (refunds, 6-month access) and lib/pricing (features, price label).

import { FREE_FEATURES, PAID_FEATURES, priceLabel, priceFromLabel } from '@/lib/pricing'
import { ACCESS_MONTHS, FREE_PROJECT_CAP } from '@/lib/entitlement'
import { SITE_URL } from '@/lib/blog/posts'

export interface FaqItem { q: string; a: string }

export function landingFaq(projectPrice: string): FaqItem[] {
  const price = projectPrice || 'a one-time fee'
  return [
    {
      q: 'Does Methea write my thesis or dissertation for me?',
      a: 'No. Methea is a thinking tool, not a writing tool. It helps you sharpen your research question, choose a theory, build a framework, plan your methodology, draft an interview guide and code your transcripts. You write the discussion, the conclusion and the final text yourself — Methea never produces prose for you to submit.',
    },
    {
      q: 'Can I try it without creating an account?',
      a: `Yes. Start with your topic — no sign-up and no credit card. Methea refines your research question first; you only create an account when you want to save your work. The free plan covers up to ${FREE_PROJECT_CAP} projects.`,
    },
    {
      q: 'How much does Methea cost?',
      a: `Free covers ${FREE_FEATURES.join(', ').toLowerCase()}. The Project plan is ${price} per project, paid once — no subscription — and unlocks ${PAID_FEATURES.join(', ').toLowerCase()} for ${ACCESS_MONTHS} months. Departments and cohorts can talk to us about institutional pricing.`,
    },
    {
      q: `What happens after ${ACCESS_MONTHS} months?`,
      a: `Your project stays viewable. The paid features for that project are unlocked for ${ACCESS_MONTHS} months from the date of payment, which covers a typical Masters dissertation or a stage of a PhD.`,
    },
    {
      q: 'Can I get a refund?',
      a: 'Yes. Within 14 days of purchase you can get a full refund, no questions asked, even if you have already used the paid features. Payments and refunds are handled by Paddle, our merchant of record — use the link in your receipt email or paddle.net.',
    },
    {
      q: 'Are the citations real?',
      a: 'Methea suggests theories only from a curated library and checks every citation against OpenAlex before you see it. Verified citations are marked; anything that cannot be verified is flagged, never hidden. It does not invent authors, titles or DOIs.',
    },
    {
      q: 'How is Methea different from ChatGPT?',
      a: 'ChatGPT answers whatever you ask and can invent sources. Methea walks you through the research process in order — question, theory, framework, methodology, data collection, analysis — keeps every step connected to your research question, and verifies citations. It asks you questions at key points instead of thinking for you.',
    },
    {
      q: 'Is it allowed by my university and supervisor?',
      a: 'Rules on AI differ between universities, so check your institution\'s policy and tell your supervisor which tools you use. Methea is built to stay on the right side of those rules: it scaffolds your thinking and never writes text you would submit as your own. Your data is not used to train AI models.',
    },
  ]
}

/** JSON-LD for the landing page: the product with its offers, plus the FAQ. */
export function landingJsonLd(faq: FaqItem[], projectPriceLabel: string): object[] {
  const projectPrice = priceFromLabel(projectPriceLabel)
  const offers: object[] = [
    {
      '@type': 'Offer',
      name: 'Free',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      description: `Up to ${FREE_PROJECT_CAP} projects: ${FREE_FEATURES.join(', ')}.`,
      url: `${SITE_URL}/#pricing`,
    },
  ]
  if (projectPrice) {
    offers.push({
      '@type': 'Offer',
      name: 'Project',
      price: String(projectPrice),
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      description: `One-time payment per project, ${ACCESS_MONTHS} months of full access: ${PAID_FEATURES.join(', ')}. 14-day money-back guarantee.`,
      url: `${SITE_URL}/#pricing`,
    })
  }
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Methea',
      url: SITE_URL,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web',
      description:
        'Methea guides Masters and PhD students from assignment brief to structured research findings: research question, theory, framework, methodology, interview guide and analysis. A thinking tool, not a writing tool.',
      audience: { '@type': 'EducationalAudience', educationalRole: 'student' },
      offers,
      publisher: { '@type': 'Organization', name: 'Methea', url: SITE_URL },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    },
  ]
}

/** Project price label for logged-out visitors, e.g. "$49" (variant A). */
export function landingProjectPrice(): string {
  return priceLabel(process.env.NEXT_PUBLIC_PRICE_LABEL_A)
}
