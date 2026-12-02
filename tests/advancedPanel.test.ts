import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import AdvancedPanel from '../src/ui/controls/AdvancedPanel'
import { MAX_SEED, defaultAdvanced } from '../src/state/advancedSettings'
import type { AdvancedSettings } from '../src/state/advancedSettings'

function html(advanced: AdvancedSettings = defaultAdvanced(123)): string {
  return renderToString(createElement(AdvancedPanel, { advanced, onChange: () => {} }))
}

describe('advanced panel', () => {
  it('has the title "Advanced assumptions" and starts closed', () => {
    const out = html()
    expect(out).toContain('<summary>Advanced assumptions</summary>')
    expect(out).toMatch(/<details/)
    expect(out).not.toMatch(/<details[^>]* open/)
  })

  it('shows the starting position: 70% removal, 50% fogging strength, surge on', () => {
    const out = html()
    expect(out).toContain('<strong>70%</strong>')
    expect(out).toContain('<strong>50%</strong>')
    expect(out).toContain('checked=""')
  })

  it('shows the values it is given as percents', () => {
    const out = html({ ...defaultAdvanced(1), immatureRemoval: 0.4, foggingStrength: 0.8 })
    expect(out).toContain('<strong>40%</strong>')
    expect(out).toContain('<strong>80%</strong>')
  })

  it('rounds a share to a whole percent', () => {
    expect(html({ ...defaultAdvanced(1), immatureRemoval: 0.456 })).toContain('<strong>46%</strong>')
  })

  it('puts the two sliders at the shown percents, from 0 to 100', () => {
    const out = html({ ...defaultAdvanced(1), immatureRemoval: 0.4, foggingStrength: 0.8 })
    expect(out).toMatch(/type="range"[^>]*min="0"[^>]*max="100"[^>]*value="40"/)
    expect(out).toMatch(/type="range"[^>]*min="0"[^>]*max="100"[^>]*value="80"/)
  })

  it('the surge checkbox is not checked when the surge is off', () => {
    expect(html({ ...defaultAdvanced(1), surgeOn: false })).not.toContain('checked=""')
  })

  it('shows the seed in a number input from 0 to MAX_SEED', () => {
    const out = html(defaultAdvanced(123))
    expect(out).toMatch(/type="number"[^>]*max="999999999"[^>]*value="123"/)
    expect(out).toContain(`max="${MAX_SEED}"`)
  })

  it('says that fogging strength is a placeholder and not a PHO number', () => {
    const out = html()
    expect(out).toContain('placeholder assumption')
    expect(out).toContain('not a PHO number')
  })

  it('says that fogging on or off is set in the policy controls', () => {
    expect(html()).toContain('Fogging on or off is set')
  })

  it('has a reset button that names the new random seed', () => {
    expect(html()).toContain('Reset to the starting position (new random seed)')
  })

  it('nothing is disabled', () => {
    expect(html()).not.toContain('disabled=""')
  })
})