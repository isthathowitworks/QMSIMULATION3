import { describe, it, expect } from 'vitest'
import {
  MAX_SEED,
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