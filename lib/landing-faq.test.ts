import { describe, expect, it } from 'vitest'
import { landingFaq, landingJsonLd } from './landing-faq'

describe('landing FAQ + JSON-LD', () => {
  it('lists Free and Project offers with the project price from the label', () => {
    const [app] = landingJsonLd(landingFaq('$49'), '$49') as Array<{ offers: Array<{ name: string; price: string; priceCurrency: string }> }>
    expect(app.offers.map(o => [o.name, o.price, o.priceCurrency])).toEqual([['Free', '0', 'USD'], ['Project', '49', 'USD']])
  })

  it('leaves out the Project offer when no price label is set', () => {
    const [app] = landingJsonLd(landingFaq(''), '') as Array<{ offers: unknown[] }>
    expect(app.offers).toHaveLength(1)
  })

  it('FAQPage markup carries exactly the visible questions and answers', () => {
    const faq = landingFaq('$49')
    const [, page] = landingJsonLd(faq, '$49') as Array<{ mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }> }>
    expect(page.mainEntity.map(e => [e.name, e.acceptedAnswer.text])).toEqual(faq.map(f => [f.q, f.a]))
    expect(faq.find(f => f.q.startsWith('How much'))?.a).toContain('$49 per project')
  })
})
