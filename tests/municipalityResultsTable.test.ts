import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { MunicipalityRow } from '../src/state/municipalityTable'
import MunicipalityResultsTable from '../src/ui/run/MunicipalityResultsTable'

function render(rows: MunicipalityRow[]): string {
  return renderToStaticMarkup(createElement(MunicipalityResultsTable, { rows }))
}

function row(name: string, overrides: Partial<MunicipalityRow> = {}): MunicipalityRow {
  return {
    name,
    people: 1000,
    baselineInfections: 40,
    baselinePerThousand: 40,
    policyInfections: 10,
    policyPerThousand: 10,
    percentReduction: 75,
    ...overrides,
  }
}

const daet = row('Daet', {
  people: 18986,
  baselineInfections: 1234,
  baselinePerThousand: 77.8765,
  policyInfections: 300,
  policyPerThousand: 18.2,
  percentReduction: 75,
})

describe('MunicipalityResultsTable', () => {
  it('shows the title and the four column headings', () => {
    const markup = render([daet])
    expect(markup).toContain('aria-label="Results per municipality"')
    expect(markup).toContain('>Results per municipality</h3>')
    for (const heading of ['Municipality', 'Do nothing', 'Your policy', 'Change']) {
      expect(markup).toContain(`<th scope="col">${heading}</th>`)
    }
  })

  it('shows one row for each municipality, in the order it is given', () => {
    const markup = render([row('Labo'), row('Daet'), row('Vinzons')])
    expect(markup.match(/<tr/g)).toHaveLength(4) // the heading row and three municipalities
    expect(markup.indexOf('>Labo<')).toBeLessThan(markup.indexOf('>Daet<'))
    expect(markup.indexOf('>Daet<')).toBeLessThan(markup.indexOf('>Vinzons<'))
  })

  it('shows the people under the name, with a thousands separator', () => {
    expect(render([daet])).toContain('>18,986 people<')
  })

  it('shows the infections of both runs with a thousands separator', () => {
    const markup = render([daet])
    expect(markup).toContain('>1,234<')
    expect(markup).toContain('>300<')
  })

  it('shows the infections per 1,000 people with at most three digits', () => {
    const markup = render([daet])
    expect(markup).toContain('>77.9 per 1,000<')
    expect(markup).toContain('>18.2 per 1,000<')
  })

  it('says how much fewer infections the policy gives', () => {
    expect(render([row('A', { percentReduction: 75 })])).toContain('>75% fewer<')
  })

  it('says how much more infections the policy gives when it is worse', () => {
    expect(render([row('A', { percentReduction: -50 })])).toContain('>50% more<')
  })

  it('shows 99% and not 100% when the reduction is 99.6, and 100% only for exactly 100', () => {
    expect(render([row('A', { percentReduction: 99.6 })])).toContain('>99% fewer<')
    expect(render([row('A', { percentReduction: 100 })])).toContain('>100% fewer<')
  })

  it('says "No change" when the change rounds to 0', () => {
    expect(render([row('A', { percentReduction: 0.2 })])).toContain('>No change<')
    expect(render([row('A', { percentReduction: -0.3 })])).toContain('>No change<')
  })

  it('shows n/a when do nothing has no infections', () => {
    expect(render([row('A', { baselineInfections: 0, baselinePerThousand: 0, policyInfections: 0, policyPerThousand: 0, percentReduction: null })])).toContain('>n/a<')
  })

  it('shows 0 and no NaN for a municipality with no people or infections', () => {
    const markup = render([
      row('Quiet', { people: 0, baselineInfections: 0, baselinePerThousand: 0, policyInfections: 0, policyPerThousand: 0, percentReduction: null }),
    ])
    expect(markup).not.toContain('NaN')
    expect(markup).toContain('>0 people<')
    expect(markup).toContain('>0 per 1,000<')
  })

  it('says that the counts are simulated people and not real case numbers', () => {
    const markup = render([daet])
    expect(markup).toContain('simulated people in the model, not real case numbers')
    expect(markup).toContain('Sorted by the infections with do nothing, the most first.')
  })

  it('shows a note and no table when there are no rows', () => {
    const markup = render([])
    expect(markup).toContain('There are no municipalities to show.')
    expect(markup).not.toContain('<table')
  })

  it('does not use the class names of the map cards', () => {
    expect(render([daet])).not.toContain('map-card')
  })
})