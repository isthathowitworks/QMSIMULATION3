import { describe, it, expect } from 'vitest'
import {
  DEFAULT_RAIN_MULTIPLIER,
  DEFAULT_TEMPERATURE_SHIFT,
  MAX_RAIN_MULTIPLIER,
  MAX_SEED,
  MAX_TEMPERATURE_SHIFT,
  MIN_RAIN_MULTIPLIER,
  MIN_TEMPERATURE_SHIFT,
  clampAdvanced,
  defaultAdvanced,
  randomSeed,
} from '../src/state/advancedSettings'
import type { AdvancedSettings } from '../src/state/advancedSettings'
import { DEFAULT_PARAMS } from '../src/engine/params'

const NORMAL: AdvancedSettings = {
  immatureRemoval: 0.4,
  foggingStrength: 0.8,
  surgeOn: false,
  seed: 123,
  temperatureShiftC: 1.5,
  rainMultiplier: 1.25,
}

describe('randomSeed', () => {
  it('gives 0 for the lowest random number', () => {
    expect(randomSeed(() => 0)).toBe(0)
  })

  it('gives a whole number from the random number', () => {
    expect(randomSeed(() => 0.5)).toBe(500_000_000)
  })

  it('never goes above MAX_SEED, even for the highest random number', () => {
    expect(randomSeed(() => 0.9999999999999999)).toBeLessThanOrEqual(MAX_SEED)
    expect(randomSeed(() => 1)).toBe(MAX_SEED)
  })

  it('with the real random numbers always gives a whole number inside the range', () => {
    for (let i = 0; i < 200; i++) {
      const seed = randomSeed()
      expect(Number.isInteger(seed)).toBe(true)
      expect(seed).toBeGreaterThanOrEqual(0)
      expect(seed).toBeLessThanOrEqual(MAX_SEED)
    }
  })
})

describe('defaultAdvanced', () => {
  it('is the starting position of the engine settings with the seed that is given', () => {
    const a = defaultAdvanced(5)
    expect(a.immatureRemoval).toBe(DEFAULT_PARAMS.cleanKill)
    expect(a.foggingStrength).toBe(DEFAULT_PARAMS.fogKill)
    expect(a.surgeOn).toBe(DEFAULT_PARAMS.importSurgeOn)
    expect(a.seed).toBe(5)
  })

  it('has 70% immature removal, 50% fogging strength and the surge on', () => {
    const a = defaultAdvanced(1)
    expect(a.immatureRemoval).toBe(0.7)
    expect(a.foggingStrength).toBe(0.5)
    expect(a.surgeOn).toBe(true)
  })

  it('fixes a seed that is out of range or not a number', () => {
    expect(defaultAdvanced(-5).seed).toBe(0)
    expect(defaultAdvanced(2_000_000_000).seed).toBe(MAX_SEED)
    expect(defaultAdvanced(NaN).seed).toBe(1)
  })

  it('gives a new object each time', () => {
    expect(defaultAdvanced(1)).not.toBe(defaultAdvanced(1))
    expect(defaultAdvanced(1)).toEqual(defaultAdvanced(1))
  })
})

describe('clampAdvanced', () => {
  it('leaves values that are inside the ranges as they are', () => {
    expect(clampAdvanced(NORMAL)).toEqual(NORMAL)
  })

  it('keeps both shares between 0 and 1', () => {
    expect(clampAdvanced({ ...NORMAL, immatureRemoval: 1.5, foggingStrength: -0.2 })).toMatchObject({
      immatureRemoval: 1,
      foggingStrength: 0,
    })
  })

  it('a share that is not a number falls back to the starting position', () => {
    const a = clampAdvanced({ ...NORMAL, immatureRemoval: NaN, foggingStrength: Infinity })
    expect(a.immatureRemoval).toBe(DEFAULT_PARAMS.cleanKill)
    expect(a.foggingStrength).toBe(DEFAULT_PARAMS.fogKill)
  })

  it('keeps surge off as off and on as on, and anything else becomes on', () => {
    expect(clampAdvanced({ ...NORMAL, surgeOn: false }).surgeOn).toBe(false)
    expect(clampAdvanced({ ...NORMAL, surgeOn: true }).surgeOn).toBe(true)
    expect(clampAdvanced({ ...NORMAL, surgeOn: 'no' as unknown as boolean }).surgeOn).toBe(true)
  })

  it('rounds a seed with decimals and keeps it between 0 and MAX_SEED', () => {
    expect(clampAdvanced({ ...NORMAL, seed: 12.6 }).seed).toBe(13)
    expect(clampAdvanced({ ...NORMAL, seed: -1 }).seed).toBe(0)
    expect(clampAdvanced({ ...NORMAL, seed: MAX_SEED + 1 }).seed).toBe(MAX_SEED)
  })

  it('a seed that is not a number falls back to 1', () => {
    expect(clampAdvanced({ ...NORMAL, seed: NaN }).seed).toBe(1)
    expect(clampAdvanced({ ...NORMAL, seed: Infinity }).seed).toBe(1)
  })

  it('does not change the object it is given', () => {
    const input = { ...NORMAL, immatureRemoval: 2 }
    clampAdvanced(input)
    expect(input.immatureRemoval).toBe(2)
  })
})

// ---- 7.4b: the what-if weather ----

describe('weather values (7.4b)', () => {
  it('7.4b: the ranges are -3 to +3 degrees and 0.5 to 2 times the rain', () => {
    expect(MIN_TEMPERATURE_SHIFT).toBe(-3)
    expect(MAX_TEMPERATURE_SHIFT).toBe(3)
    expect(MIN_RAIN_MULTIPLIER).toBe(0.5)
    expect(MAX_RAIN_MULTIPLIER).toBe(2)
  })

  it('7.4b: the starting position is the real weather: no shift and the real rain', () => {
    expect(DEFAULT_TEMPERATURE_SHIFT).toBe(0)
    expect(DEFAULT_RAIN_MULTIPLIER).toBe(1)
    const a = defaultAdvanced(1)
    expect(a.temperatureShiftC).toBe(0)
    expect(a.rainMultiplier).toBe(1)
  })

  it('7.4b: the starting position is inside the ranges', () => {
    expect(DEFAULT_TEMPERATURE_SHIFT).toBeGreaterThanOrEqual(MIN_TEMPERATURE_SHIFT)
    expect(DEFAULT_TEMPERATURE_SHIFT).toBeLessThanOrEqual(MAX_TEMPERATURE_SHIFT)
    expect(DEFAULT_RAIN_MULTIPLIER).toBeGreaterThanOrEqual(MIN_RAIN_MULTIPLIER)
    expect(DEFAULT_RAIN_MULTIPLIER).toBeLessThanOrEqual(MAX_RAIN_MULTIPLIER)
  })

  it('7.4b: values inside the ranges stay as they are, also with decimals and at the ends', () => {
    expect(clampAdvanced({ ...NORMAL, temperatureShiftC: -0.5, rainMultiplier: 0.75 })).toMatchObject({
      temperatureShiftC: -0.5,
      rainMultiplier: 0.75,
    })
    expect(clampAdvanced({ ...NORMAL, temperatureShiftC: -3, rainMultiplier: 0.5 })).toMatchObject({
      temperatureShiftC: -3,
      rainMultiplier: 0.5,
    })
    expect(clampAdvanced({ ...NORMAL, temperatureShiftC: 3, rainMultiplier: 2 })).toMatchObject({
      temperatureShiftC: 3,
      rainMultiplier: 2,
    })
  })

  it('7.4b: a temperature shift outside the range is kept at the nearest end', () => {
    expect(clampAdvanced({ ...NORMAL, temperatureShiftC: -10 }).temperatureShiftC).toBe(-3)
    expect(clampAdvanced({ ...NORMAL, temperatureShiftC: 10 }).temperatureShiftC).toBe(3)
  })

  it('7.4b: a rain multiplier outside the range is kept at the nearest end', () => {
    expect(clampAdvanced({ ...NORMAL, rainMultiplier: 0 }).rainMultiplier).toBe(0.5)
    expect(clampAdvanced({ ...NORMAL, rainMultiplier: -1 }).rainMultiplier).toBe(0.5)
    expect(clampAdvanced({ ...NORMAL, rainMultiplier: 5 }).rainMultiplier).toBe(2)
  })

  it('7.4b: a weather value that is not a number falls back to the real weather', () => {
    const a = clampAdvanced({ ...NORMAL, temperatureShiftC: NaN, rainMultiplier: NaN })
    expect(a.temperatureShiftC).toBe(0)
    expect(a.rainMultiplier).toBe(1)
    const b = clampAdvanced({ ...NORMAL, temperatureShiftC: Infinity, rainMultiplier: -Infinity })
    expect(b.temperatureShiftC).toBe(0)
    expect(b.rainMultiplier).toBe(1)
  })

  it('7.4b: a weather value that is text falls back to the real weather', () => {
    const a = clampAdvanced({
      ...NORMAL,
      temperatureShiftC: '2' as unknown as number,
      rainMultiplier: '1.5' as unknown as number,
    })
    expect(a.temperatureShiftC).toBe(0)
    expect(a.rainMultiplier).toBe(1)
  })

  it('7.4b: clamping the weather values changes nothing else', () => {
    const a = clampAdvanced({ ...NORMAL, temperatureShiftC: 99, rainMultiplier: 99 })
    expect(a).toEqual({ ...NORMAL, temperatureShiftC: 3, rainMultiplier: 2 })
  })

  it('7.4b: does not change the object it is given', () => {
    const input = { ...NORMAL, temperatureShiftC: 99, rainMultiplier: 99 }
    clampAdvanced(input)
    expect(input.temperatureShiftC).toBe(99)
    expect(input.rainMultiplier).toBe(99)
  })
})