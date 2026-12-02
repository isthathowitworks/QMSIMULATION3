import { describe, it, expect } from 'vitest'
import { buildRunInput } from '../src/state/runInput'
import { DEFAULT_CONTROLS, withSameValueForAll } from '../src/state/policyControls'
import { defaultAdvanced } from '../src/state/advancedSettings'
import { DEFAULT_PARAMS } from '../src/engine/params'

describe('buildRunInput', () => {
  it('passes the policy controls on', () => {
    const input = buildRunInput(
      { ...DEFAULT_CONTROLS, cleaningInterval: 3, foggingOn: false, foggingTrigger: 5 },
      DEFAULT_PARAMS,
      42,
    )
    expect(input.seed).toBe(42)
    expect(input.cleaningIntervalDays).toBe(3)
    expect(input.foggingOn).toBe(false)
    expect(input.foggingTrigger).toBe(5)
  })

  it('the compliance slider replaces the base compliance, everything else stays', () => {
    const input = buildRunInput({ ...DEFAULT_CONTROLS, compliance: 0.26 }, DEFAULT_PARAMS, 1)
    expect(input.params.compliance).toBe(0.26)
    expect(input.params).toEqual({ ...DEFAULT_PARAMS, compliance: 0.26 })
  })

  it('no cleaning is interval 0', () => {
    const input = buildRunInput({ ...DEFAULT_CONTROLS, cleaningInterval: 0, compliance: 0 }, DEFAULT_PARAMS, 1)
    expect(input.cleaningIntervalDays).toBe(0)
    expect(input.params.compliance).toBe(0)
  })

  it('does not change the base settings', () => {
    const base = { ...DEFAULT_PARAMS }
    buildRunInput({ ...DEFAULT_CONTROLS, compliance: 0.9 }, base, 1)
    expect(base).toEqual(DEFAULT_PARAMS)
  })

  // ---- 7.2b: per-municipality values ----

  it('7.2b: without per-municipality values no list is sent', () => {
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 1)
    expect(input.cleaningIntervalsByMunicipality).toBeUndefined()
    expect(input.complianceByMunicipality).toBeUndefined()
    expect(input.foggingTriggersByMunicipality).toBeUndefined()
    expect('cleaningIntervalsByMunicipality' in input).toBe(false)
  })

  it('7.2b: per-municipality values go out as three lists in the same order', () => {
    const controls = {
      ...DEFAULT_CONTROLS,
      perMunicipality: [
        { cleaningInterval: 3, compliance: 0.9, foggingTrigger: 2 },
        { cleaningInterval: 0, compliance: 0.1, foggingTrigger: 7 },
        { cleaningInterval: 14, compliance: 0.5, foggingTrigger: 20 },
      ],
    }
    const input = buildRunInput(controls, DEFAULT_PARAMS, 1)
    expect(input.cleaningIntervalsByMunicipality).toEqual([3, 0, 14])
    expect(input.complianceByMunicipality).toEqual([0.9, 0.1, 0.5])
    expect(input.foggingTriggersByMunicipality).toEqual([2, 7, 20])
  })

  it('7.2b: the one-value fields and fogging on or off are still sent next to the lists', () => {
    const controls = {
      ...withSameValueForAll({ ...DEFAULT_CONTROLS, cleaningInterval: 3, compliance: 0.75, foggingOn: false }, 2),
    }
    const input = buildRunInput(controls, DEFAULT_PARAMS, 9)
    expect(input.cleaningIntervalDays).toBe(3)
    expect(input.foggingOn).toBe(false)
    expect(input.foggingTrigger).toBe(DEFAULT_CONTROLS.foggingTrigger)
    expect(input.params.compliance).toBe(0.75)
    expect(input.seed).toBe(9)
    expect(input.complianceByMunicipality).toEqual([0.75, 0.75])
  })

  it('7.2b: an empty list of entries sends no lists', () => {
    const input = buildRunInput({ ...DEFAULT_CONTROLS, perMunicipality: [] }, DEFAULT_PARAMS, 1)
    expect('cleaningIntervalsByMunicipality' in input).toBe(false)
    expect('complianceByMunicipality' in input).toBe(false)
    expect('foggingTriggersByMunicipality' in input).toBe(false)
  })

  it('7.2b: the lists are copies, so later changes to the entries do not reach the request', () => {
    const controls = withSameValueForAll(DEFAULT_CONTROLS, 2)
    const input = buildRunInput(controls, DEFAULT_PARAMS, 1)
    controls.perMunicipality![0].cleaningInterval = 30
    expect(input.cleaningIntervalsByMunicipality).toEqual([7, 7])
  })

  // ---- 7.3b: advanced settings ----

  it('7.3b: without advanced settings the three engine values stay as in the base', () => {
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 1)
    expect(input.params.cleanKill).toBe(DEFAULT_PARAMS.cleanKill)
    expect(input.params.fogKill).toBe(DEFAULT_PARAMS.fogKill)
    expect(input.params.importSurgeOn).toBe(DEFAULT_PARAMS.importSurgeOn)
  })

  it('7.3b: the advanced settings replace cleanKill, fogKill and importSurgeOn, and nothing else', () => {
    const advanced = {
      immatureRemoval: 0.4,
      foggingStrength: 0.8,
      surgeOn: false,
      seed: 5,
      temperatureShiftC: 0,
      rainMultiplier: 1,
    }
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 1, advanced)
    expect(input.params.cleanKill).toBe(0.4)
    expect(input.params.fogKill).toBe(0.8)
    expect(input.params.importSurgeOn).toBe(false)
    expect(input.params).toEqual({
      ...DEFAULT_PARAMS,
      compliance: DEFAULT_CONTROLS.compliance,
      cleanKill: 0.4,
      fogKill: 0.8,
      importSurgeOn: false,
    })
  })

  it('7.3b: the seed of the request is the seed that is given in, not the one in the advanced settings', () => {
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 77, defaultAdvanced(5))
    expect(input.seed).toBe(77)
  })

  it('7.3b: the compliance slider still replaces the base compliance next to the advanced settings', () => {
    const input = buildRunInput({ ...DEFAULT_CONTROLS, compliance: 0.26 }, DEFAULT_PARAMS, 1, defaultAdvanced(1))
    expect(input.params.compliance).toBe(0.26)
  })

  it('7.3b: the starting position of the advanced settings gives the same engine values as the base', () => {
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 1, defaultAdvanced(1))
    expect(input.params).toEqual({ ...DEFAULT_PARAMS, compliance: DEFAULT_CONTROLS.compliance })
  })

  it('7.3b: does not change the base settings or the advanced settings', () => {
    const base = { ...DEFAULT_PARAMS }
    const advanced = {
      immatureRemoval: 0.1,
      foggingStrength: 0.2,
      surgeOn: false,
      seed: 3,
      temperatureShiftC: 0,
      rainMultiplier: 1,
    }
    buildRunInput(DEFAULT_CONTROLS, base, 1, advanced)
    expect(base).toEqual(DEFAULT_PARAMS)
    expect(advanced).toEqual({
      immatureRemoval: 0.1,
      foggingStrength: 0.2,
      surgeOn: false,
      seed: 3,
      temperatureShiftC: 0,
      rainMultiplier: 1,
    })
  })

  // ---- 7.4b: what-if weather ----

  it('7.4b: without advanced settings no weather fields are sent', () => {
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 1)
    expect('temperatureShiftC' in input).toBe(false)
    expect('rainMultiplier' in input).toBe(false)
  })

  it('7.4b: the weather values of the advanced settings are sent as they are', () => {
    const advanced = { ...defaultAdvanced(5), temperatureShiftC: -2.5, rainMultiplier: 1.75 }
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 1, advanced)
    expect(input.temperatureShiftC).toBe(-2.5)
    expect(input.rainMultiplier).toBe(1.75)
  })

  it('7.4b: the starting position sends no shift (0) and the real rain (1)', () => {
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 1, defaultAdvanced(1))
    expect(input.temperatureShiftC).toBe(0)
    expect(input.rainMultiplier).toBe(1)
  })

  it('7.4b: the weather values are not put into the engine settings', () => {
    const advanced = { ...defaultAdvanced(5), temperatureShiftC: 2, rainMultiplier: 1.5 }
    const input = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 1, advanced)
    expect(input.params).toEqual({ ...DEFAULT_PARAMS, compliance: DEFAULT_CONTROLS.compliance })
    expect('temperatureShiftC' in input.params).toBe(false)
    expect('rainMultiplier' in input.params).toBe(false)
  })

  it('7.4b: the weather values are sent next to the per-municipality lists', () => {
    const advanced = { ...defaultAdvanced(5), temperatureShiftC: 1, rainMultiplier: 0.5 }
    const input = buildRunInput(withSameValueForAll(DEFAULT_CONTROLS, 2), DEFAULT_PARAMS, 1, advanced)
    expect(input.temperatureShiftC).toBe(1)
    expect(input.rainMultiplier).toBe(0.5)
    expect(input.cleaningIntervalsByMunicipality).toEqual([7, 7])
  })

  it('7.4b: the compliance, the seed and the policy fields are the same with or without the weather values', () => {
    const plain = buildRunInput(DEFAULT_CONTROLS, DEFAULT_PARAMS, 9, defaultAdvanced(1))
    const weather = buildRunInput(
      DEFAULT_CONTROLS,
      DEFAULT_PARAMS,
      9,
      { ...defaultAdvanced(1), temperatureShiftC: 3, rainMultiplier: 2 },
    )
    expect(weather.seed).toBe(plain.seed)
    expect(weather.params).toEqual(plain.params)
    expect(weather.cleaningIntervalDays).toBe(plain.cleaningIntervalDays)
    expect(weather.foggingOn).toBe(plain.foggingOn)
    expect(weather.foggingTrigger).toBe(plain.foggingTrigger)
  })
})