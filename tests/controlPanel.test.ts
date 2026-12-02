import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import ControlPanel from '../src/ui/controls/ControlPanel'
import {
  DEFAULT_CONTROLS,
  CLEANING_PRESETS,
  setMunicipality,
  withSameValueForAll,
} from '../src/state/policyControls'
import type { PolicyControls } from '../src/state/policyControls'

function html(controls: PolicyControls = DEFAULT_CONTROLS, municipalityNames?: string[]): string {
  return renderToString(
    createElement(ControlPanel, { controls, onChange: () => {}, municipalityNames }),
  )
}

const NAMES = ['Alpha', 'Beta', 'Gamma']

describe('control panel', () => {
  it('shows all six presets', () => {
    const out = html()
    for (const p of CLEANING_PRESETS) expect(out).toContain(p.label)
  })

  it('shows the starting position', () => {
    const out = html()
    expect(out).toContain('Every 7 days')
    expect(out).toContain('50%')
    expect(out).toContain('1 reported case in 7 days')
  })

  it('marks exactly one preset as active', () => {
    expect(html().split('aria-pressed="true"').length - 1).toBe(1)
    expect(html({ ...DEFAULT_CONTROLS, compliance: 0.4 }).split('aria-pressed="true"').length - 1).toBe(0)
  })

  it('interval 0 reads as no cleaning', () => {
    expect(html({ ...DEFAULT_CONTROLS, cleaningInterval: 0 })).toContain('<strong>No cleaning</strong>')
  })

  it('warns when compliance is above the PHO estimate', () => {
    expect(html({ ...DEFAULT_CONTROLS, compliance: 0.75 })).toMatch(/hypothetical/)
    expect(html()).not.toMatch(/hypothetical/)
  })

  it('turns the trigger slider off when fogging is off', () => {
    expect(html()).not.toContain('disabled=""')
    expect(html({ ...DEFAULT_CONTROLS, foggingOn: false })).toContain('disabled=""')
  })

  it('says cases when the trigger is more than 1', () => {
    expect(html({ ...DEFAULT_CONTROLS, foggingTrigger: 5 })).toContain('5 reported cases in 7 days')
  })
})

describe('control panel, per municipality (7.2c)', () => {
  const perMode = withSameValueForAll(DEFAULT_CONTROLS, NAMES.length)

  it('shows no switch and no table without names', () => {
    const out = html()
    expect(out).not.toContain('One value for all')
    expect(out).not.toContain('Per municipality')
    expect(out).not.toContain('muni-table')
  })

  it('shows the switch but no table when there are names and no entries', () => {
    const out = html(DEFAULT_CONTROLS, NAMES)
    expect(out).toContain('One value for all')
    expect(out).toContain('Per municipality')
    expect(out).not.toContain('muni-table')
    expect(out).toContain('Weekly, low compliance')
  })

  it('shows the table with every name when there are entries', () => {
    const out = html(perMode, NAMES)
    expect(out).toContain('muni-table')
    for (const name of NAMES) expect(out).toContain(name)
  })

  it('hides the presets and the main sliders in per municipality mode', () => {
    const out = html(perMode, NAMES)
    expect(out).not.toContain('Weekly, low compliance')
    expect(out).not.toContain('Cleaning interval:')
    expect(out).not.toContain('Household compliance:')
    expect(out).not.toContain('Fogging trigger:')
  })

  it('marks only "Per municipality" as pressed in per municipality mode', () => {
    expect(html(perMode, NAMES).split('aria-pressed="true"').length - 1).toBe(1)
  })

  it('shows the values of each municipality in its row', () => {
    const controls = setMunicipality(
      DEFAULT_CONTROLS,
      1,
      { cleaningInterval: 14, compliance: 0.3, foggingTrigger: 5 },
      NAMES.length,
    )
    const out = html(controls, NAMES)
    expect(out).toMatch(/aria-label="Beta: cleaning interval in days"[^>]*value="14"/)
    expect(out).toMatch(/aria-label="Beta: household compliance in percent"[^>]*value="30"/)
    expect(out).toMatch(/aria-label="Beta: fogging trigger in reported cases in 7 days"[^>]*value="5"/)
    expect(out).toMatch(/aria-label="Alpha: cleaning interval in days"[^>]*value="7"/)
  })

  it('a row with a missing entry shows the main values', () => {
    const controls: PolicyControls = {
      ...DEFAULT_CONTROLS,
      perMunicipality: [{ cleaningInterval: 14, compliance: 0.3, foggingTrigger: 5 }],
    }
    const out = html(controls, NAMES)
    expect(out).toMatch(/aria-label="Alpha: cleaning interval in days"[^>]*value="14"/)
    expect(out).toMatch(/aria-label="Gamma: cleaning interval in days"[^>]*value="7"/)
    expect(out).toMatch(/aria-label="Gamma: household compliance in percent"[^>]*value="50"/)
  })

  it('turns the trigger inputs of the table off when fogging is off', () => {
    expect(html(perMode, NAMES)).not.toContain('disabled=""')
    const off = html({ ...perMode, foggingOn: false }, NAMES)
    expect(off.split('disabled=""').length - 1).toBe(NAMES.length)
  })

  it('warns when any row is above the PHO estimate', () => {
    expect(html(perMode, NAMES)).not.toMatch(/hypothetical/)
    const high = setMunicipality(DEFAULT_CONTROLS, 2, { compliance: 0.75 }, NAMES.length)
    expect(html(high, NAMES)).toMatch(/hypothetical/)
  })

  it('names the main values on the reset button and says fogging is for the whole province', () => {
    const out = html({ ...perMode, cleaningInterval: 3, compliance: 0.4, foggingTrigger: 2 }, NAMES)
    expect(out).toContain('Reset every row to the main values (Every 3 days, 40%, trigger 2)')
    expect(out).toContain('whole province')
  })

  it('explains the situation when there are entries but no names', () => {
    const out = html(perMode)
    expect(out).toContain('Back to one value for all')
    expect(out).toContain('not available')
    expect(out).not.toContain('muni-table')
  })
})