import { describe, it, expect } from 'vitest'
import {
  DEFAULT_CONTROLS,
  CLEANING_PRESETS,
  MAX_RUNS,
  applyPreset,
  clampControls,
  matchingPreset,
  setMunicipality,
  withoutOverrides,
  withSameValueForAll,
} from '../src/state/policyControls'

describe('policy controls', () => {
  it('the starting position is inside every range', () => {
    expect(clampControls(DEFAULT_CONTROLS)).toEqual(DEFAULT_CONTROLS)
  })

  it('has the six presets from the plan', () => {
    expect(CLEANING_PRESETS.map((p) => p.label)).toEqual([
      'No cleaning',
      'Weekly, low compliance',
      'Weekly, moderate compliance',
      'Weekly, high compliance',
      'Frequent',
      'Infrequent',
    ])
  })

  it('a preset changes interval and compliance only', () => {
    const start = { ...DEFAULT_CONTROLS, foggingOn: false, foggingTrigger: 5, runs: 3 }
    const frequent = CLEANING_PRESETS.find((p) => p.id === 'frequent')!
    const next = applyPreset(start, frequent)
    expect(next.cleaningInterval).toBe(3)
    expect(next.compliance).toBe(0.5)
    expect(next.foggingOn).toBe(false)
    expect(next.foggingTrigger).toBe(5)
    expect(next.runs).toBe(3)
  })

  it('the no cleaning preset means interval 0 and compliance 0', () => {
    const none = CLEANING_PRESETS.find((p) => p.id === 'none')!
    const next = applyPreset(DEFAULT_CONTROLS, none)
    expect(next.cleaningInterval).toBe(0)
    expect(next.compliance).toBe(0)
  })

  it('clamps values to their ranges', () => {
    const c = clampControls({
      cleaningInterval: 99,
      compliance: 1.7,
      foggingOn: true,
      foggingTrigger: 0,
      runs: 500,
    })
    expect(c.cleaningInterval).toBe(30)
    expect(c.compliance).toBe(1)
    expect(c.foggingTrigger).toBe(1)
    expect(c.runs).toBe(MAX_RUNS)
    expect(clampControls({ ...DEFAULT_CONTROLS, cleaningInterval: -4, compliance: -1 })).toMatchObject({
      cleaningInterval: 0,
      compliance: 0,
    })
  })

  it('rounds whole-number controls and replaces bad values', () => {
    const c = clampControls({
      cleaningInterval: 6.6,
      compliance: Number.NaN,
      foggingOn: true,
      foggingTrigger: Number.NaN,
      runs: 2.4,
    })
    expect(c.cleaningInterval).toBe(7)
    expect(c.compliance).toBe(DEFAULT_CONTROLS.compliance)
    expect(c.foggingTrigger).toBe(DEFAULT_CONTROLS.foggingTrigger)
    expect(c.runs).toBe(2)
  })

  it('finds the preset that matches the controls', () => {
    expect(matchingPreset(DEFAULT_CONTROLS)?.id).toBe('weekly-moderate')
    expect(matchingPreset({ ...DEFAULT_CONTROLS, compliance: 0.4 })).toBeNull()
  })

  // ---- 7.2b: per-municipality values ----

  it('7.2b: the starting position has no per-municipality values', () => {
    expect(DEFAULT_CONTROLS.perMunicipality).toBeUndefined()
    expect('perMunicipality' in clampControls(DEFAULT_CONTROLS)).toBe(false)
  })

  it('7.2b: same value for all gives every municipality the main interval, compliance and trigger', () => {
    const start = { ...DEFAULT_CONTROLS, cleaningInterval: 3, compliance: 0.75, foggingTrigger: 4 }
    const next = withSameValueForAll(start, 12)
    expect(next.perMunicipality).toHaveLength(12)
    for (const row of next.perMunicipality ?? []) {
      expect(row).toEqual({ cleaningInterval: 3, compliance: 0.75, foggingTrigger: 4 })
    }
    expect(next).toMatchObject({ cleaningInterval: 3, compliance: 0.75, foggingOn: true, foggingTrigger: 4, runs: 1 })
  })

  it('7.2b: same value for all gives each municipality its own entry and leaves the input alone', () => {
    const start = { ...DEFAULT_CONTROLS }
    const next = withSameValueForAll(start, 2)
    const rows = next.perMunicipality ?? []
    expect(rows[0]).not.toBe(rows[1])
    rows[0].compliance = 0.1
    expect(rows[1].compliance).toBe(DEFAULT_CONTROLS.compliance)
    expect(start).toEqual(DEFAULT_CONTROLS)
    expect(start.perMunicipality).toBeUndefined()
  })

  it('7.2b: same value for all replaces entries that were already there', () => {
    const edited = {
      ...DEFAULT_CONTROLS,
      perMunicipality: [{ cleaningInterval: 1, compliance: 1, foggingTrigger: 20 }],
    }
    const next = withSameValueForAll(edited, 2)
    expect(next.perMunicipality).toEqual([
      { cleaningInterval: 7, compliance: 0.5, foggingTrigger: 1 },
      { cleaningInterval: 7, compliance: 0.5, foggingTrigger: 1 },
    ])
  })

  it('7.2b: a count that is not a whole number of 1 or more gives one value for all', () => {
    for (const count of [0, -3, 2.5, Number.NaN]) {
      expect('perMunicipality' in withSameValueForAll(DEFAULT_CONTROLS, count)).toBe(false)
    }
  })

  it('7.2b: without overrides drops the entries and keeps everything else', () => {
    const start = withSameValueForAll({ ...DEFAULT_CONTROLS, foggingOn: false, runs: 3 }, 12)
    const next = withoutOverrides(start)
    expect('perMunicipality' in next).toBe(false)
    expect(next).toEqual({ ...DEFAULT_CONTROLS, foggingOn: false, runs: 3 })
    expect(start.perMunicipality).toHaveLength(12)
  })

  it('7.2b: clamps every entry to its range', () => {
    const c = clampControls({
      ...DEFAULT_CONTROLS,
      perMunicipality: [
        { cleaningInterval: 99, compliance: 1.7, foggingTrigger: 0 },
        { cleaningInterval: -4, compliance: -1, foggingTrigger: 99 },
        { cleaningInterval: 6.6, compliance: 0.4, foggingTrigger: 2.4 },
      ],
    })
    expect(c.perMunicipality).toEqual([
      { cleaningInterval: 30, compliance: 1, foggingTrigger: 1 },
      { cleaningInterval: 0, compliance: 0, foggingTrigger: 20 },
      { cleaningInterval: 7, compliance: 0.4, foggingTrigger: 2 },
    ])
  })

  it('7.2b: a bad value in an entry falls back to the main control, and the entry count stays', () => {
    const c = clampControls({
      ...DEFAULT_CONTROLS,
      cleaningInterval: 3,
      compliance: 0.9,
      foggingTrigger: 5,
      perMunicipality: [
        { cleaningInterval: Number.NaN, compliance: Number.NaN, foggingTrigger: Number.NaN },
        { cleaningInterval: 10, compliance: 0.2, foggingTrigger: 2 },
      ],
    })
    expect(c.perMunicipality).toEqual([
      { cleaningInterval: 3, compliance: 0.9, foggingTrigger: 5 },
      { cleaningInterval: 10, compliance: 0.2, foggingTrigger: 2 },
    ])
  })

  it('7.2b: an empty list or a value that is not a list means one value for all', () => {
    expect('perMunicipality' in clampControls({ ...DEFAULT_CONTROLS, perMunicipality: [] })).toBe(false)
    const notAList = { ...DEFAULT_CONTROLS, perMunicipality: 5 as unknown as undefined }
    expect('perMunicipality' in clampControls(notAList)).toBe(false)
  })

  it('7.2b: clamping does not change the list it was given', () => {
    const rows = [{ cleaningInterval: 99, compliance: 2, foggingTrigger: 0 }]
    clampControls({ ...DEFAULT_CONTROLS, perMunicipality: rows })
    expect(rows).toEqual([{ cleaningInterval: 99, compliance: 2, foggingTrigger: 0 }])
  })

  it('7.2b: a preset still changes only the main interval and compliance, entries stay as they are', () => {
    const start = withSameValueForAll(DEFAULT_CONTROLS, 3)
    const frequent = CLEANING_PRESETS.find((p) => p.id === 'frequent')!
    const next = applyPreset(start, frequent)
    expect(next.cleaningInterval).toBe(3)
    expect(next.perMunicipality).toEqual(start.perMunicipality)
  })

  // ---- 7.2c: changing one municipality ----

  it('7.2c: changes only the chosen municipality and keeps the other entries', () => {
    const start = {
      ...DEFAULT_CONTROLS,
      perMunicipality: [
        { cleaningInterval: 3, compliance: 0.9, foggingTrigger: 2 },
        { cleaningInterval: 10, compliance: 0.2, foggingTrigger: 7 },
        { cleaningInterval: 14, compliance: 0.5, foggingTrigger: 20 },
      ],
    }
    const next = setMunicipality(start, 1, { compliance: 0.6 }, 3)
    expect(next.perMunicipality).toEqual([
      { cleaningInterval: 3, compliance: 0.9, foggingTrigger: 2 },
      { cleaningInterval: 10, compliance: 0.6, foggingTrigger: 7 },
      { cleaningInterval: 14, compliance: 0.5, foggingTrigger: 20 },
    ])
  })

  it('7.2c: with no entries yet, the other municipalities start from the main values', () => {
    const start = { ...DEFAULT_CONTROLS, cleaningInterval: 3, compliance: 0.75, foggingTrigger: 4 }
    const next = setMunicipality(start, 0, { cleaningInterval: 0 }, 2)
    expect(next.perMunicipality).toEqual([
      { cleaningInterval: 0, compliance: 0.75, foggingTrigger: 4 },
      { cleaningInterval: 3, compliance: 0.75, foggingTrigger: 4 },
    ])
  })

  it('7.2c: keeps the main controls, fogging on or off and the runs', () => {
    const start = withSameValueForAll({ ...DEFAULT_CONTROLS, foggingOn: false, runs: 3 }, 2)
    const next = setMunicipality(start, 1, { foggingTrigger: 9 }, 2)
    expect(next).toMatchObject({ ...DEFAULT_CONTROLS, foggingOn: false, runs: 3 })
    expect(next.perMunicipality?.[1].foggingTrigger).toBe(9)
  })

  it('7.2c: clamps the changed value, and a value that is not a number falls back to the main control', () => {
    const start = withSameValueForAll(DEFAULT_CONTROLS, 2)
    expect(setMunicipality(start, 0, { cleaningInterval: 99 }, 2).perMunicipality?.[0].cleaningInterval).toBe(30)
    expect(setMunicipality(start, 0, { compliance: -1 }, 2).perMunicipality?.[0].compliance).toBe(0)
    expect(setMunicipality(start, 0, { foggingTrigger: 0 }, 2).perMunicipality?.[0].foggingTrigger).toBe(1)
    expect(setMunicipality(start, 1, { compliance: Number.NaN }, 2).perMunicipality?.[1].compliance).toBe(
      DEFAULT_CONTROLS.compliance,
    )
  })

  it('7.2c: an index or a count that is out of range changes nothing', () => {
    const start = withSameValueForAll(DEFAULT_CONTROLS, 2)
    expect(setMunicipality(start, -1, { compliance: 0.1 }, 2)).toBe(start)
    expect(setMunicipality(start, 2, { compliance: 0.1 }, 2)).toBe(start)
    expect(setMunicipality(start, 0.5, { compliance: 0.1 }, 2)).toBe(start)
    expect(setMunicipality(start, 0, { compliance: 0.1 }, 0)).toBe(start)
    expect(setMunicipality(start, 0, { compliance: 0.1 }, Number.NaN)).toBe(start)
  })

  it('7.2c: does not change the controls it was given', () => {
    const start = withSameValueForAll(DEFAULT_CONTROLS, 2)
    setMunicipality(start, 0, { cleaningInterval: 1 }, 2)
    expect(start.perMunicipality).toEqual([
      { cleaningInterval: 7, compliance: 0.5, foggingTrigger: 1 },
      { cleaningInterval: 7, compliance: 0.5, foggingTrigger: 1 },
    ])
  })
})