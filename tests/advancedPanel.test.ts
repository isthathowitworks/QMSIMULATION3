import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import AdvancedPanel from '../src/ui/controls/AdvancedPanel'
import { MAX_SEED, defaultAdvanced } from '../src/state/advancedSettings'
import type { AdvancedSettings } from '../src/state/advancedSettings'

function html(advanced: AdvancedSettings = defaultAdvanced(123)): string {
  return renderToString(createElement(AdvancedPanel, { advanced, onChange: () => {} }))
}

// how many buttons are shown as chosen
function chosenCount(out: string): number {
  return (out.match(/aria-pressed="true"/g) ?? []).length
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

  // ---- 7.4c: the weather scenario as one row of words on buttons ----

  it('7.4c: the starting position has Normal chosen, and only Normal', () => {
    const out = html(defaultAdvanced(1))
    expect(chosenCount(out)).toBe(1)
    expect(out).toMatch(/class="choice choice-on" aria-pressed="true">Normal</)
  })

  it('7.4c: shows three words on three buttons: Sunny and dry, Normal and Rainy', () => {
    const out = html()
    expect(out).toContain('>Sunny and dry</button>')
    expect(out).toContain('>Normal</button>')
    expect(out).toContain('>Rainy</button>')
    expect((out.match(/type="button" class="choice/g) ?? []).length).toBe(3)
  })

  it('7.4c: there is no temperature row any more, and no degrees are shown', () => {
    const out = html()
    for (const word of ['Cooler', 'Hotter', 'Drier', 'Rainier']) {
      expect(out).not.toContain(word)
    }
    expect(out).not.toContain('Weather scenario, temperature')
    expect(out).not.toContain('Weather scenario, rain')
    expect(out).not.toContain('°C')
  })

  it('7.4c: the weather is not set with a slider, only the two shares have sliders', () => {
    const out = html()
    expect((out.match(/type="range"/g) ?? []).length).toBe(2)
    expect(out).not.toContain('of the real rain')
  })

  it('7.4c: Sunny and dry is chosen for 70% of the real rain, and only that button', () => {
    const out = html({ ...defaultAdvanced(1), rainMultiplier: 0.7 })
    expect(chosenCount(out)).toBe(1)
    expect(out).toMatch(/class="choice choice-on" aria-pressed="true">Sunny and dry</)
  })

  it('7.4c: Rainy is chosen for 150% of the real rain, and only that button', () => {
    const out = html({ ...defaultAdvanced(1), rainMultiplier: 1.5 })
    expect(chosenCount(out)).toBe(1)
    expect(out).toMatch(/class="choice choice-on" aria-pressed="true">Rainy</)
  })

  it('7.4c: a rain value that is not on a button chooses nothing', () => {
    expect(chosenCount(html({ ...defaultAdvanced(1), rainMultiplier: 1.25 }))).toBe(0)
    expect(chosenCount(html({ ...defaultAdvanced(1), rainMultiplier: 0.5 }))).toBe(0)
  })

  it('7.4c: the row follows only the rain, a temperature shift does not change which button is chosen', () => {
    const out = html({ ...defaultAdvanced(1), temperatureShiftC: 2 })
    expect(chosenCount(out)).toBe(1)
    expect(out).toMatch(/class="choice choice-on" aria-pressed="true">Normal</)
  })

  it('7.4c: the buttons that are not chosen say so, and every button is a plain button', () => {
    const out = html(defaultAdvanced(1))
    expect((out.match(/aria-pressed="false"/g) ?? []).length).toBe(2)
    expect((out.match(/class="choice" aria-pressed="false"/g) ?? []).length).toBe(2)
    expect(out).not.toContain('type="submit"')
  })

  it('7.4c: names the row and says what the words mean, a what-if and not a forecast', () => {
    const out = html()
    expect(out).toContain('Weather scenario')
    expect(out).toContain('Normal is the real 2019 to 2025 weather')
    expect(out).toContain('30% less rain')
    expect(out).toContain('50% more rain')
    expect(out).toContain('what-if')
    expect(out).toContain('not a forecast')
    expect(out).toContain('runs the do-nothing run again')
  })

  it('7.4c: the weather words do not change what the other controls show', () => {
    const out = html({ ...defaultAdvanced(321), rainMultiplier: 1.5 })
    expect(out).toContain('<strong>70%</strong>')
    expect(out).toContain('<strong>50%</strong>')
    expect(out).toContain('checked=""')
    expect(out).toMatch(/type="number"[^>]*max="999999999"[^>]*value="321"/)
    expect(out).not.toContain('disabled=""')
  })
})