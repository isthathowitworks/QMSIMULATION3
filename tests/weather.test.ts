import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildWeather, shiftWeather } from '../src/engine/weather'
import type { WeatherFile } from '../src/engine/weather'

function small(): WeatherFile {
  // 16 days: rain is 1, 2, 3, ... 16
  return {
    start: '2019-01-01',
    days: 16,
    t2m: Array.from({ length: 16 }, () => 28),
    rain: Array.from({ length: 16 }, (_, i) => i + 1),
  }
}

describe('buildWeather', () => {
  it('keeps the start date and the number of days', () => {
    const w = buildWeather(small())
    expect(w.start).toBe('2019-01-01')
    expect(w.days).toBe(16)
    expect(w.t2m.length).toBe(16)
    expect(w.rain.length).toBe(16)
    expect(w.rain14.length).toBe(16)
  })

  it('sums only the days that exist at the start of the record', () => {
    const w = buildWeather(small())
    expect(w.rain14[0]).toBe(1)
    expect(w.rain14[2]).toBe(6) // 1 + 2 + 3
  })

  it('uses a full 14-day window once there are 14 days', () => {
    const w = buildWeather(small())
    expect(w.rain14[13]).toBe(105) // 1 + ... + 14
    expect(w.rain14[14]).toBe(119) // day 0 drops out, day 14 comes in: 105 - 1 + 15
    expect(w.rain14[15]).toBe(133) // 119 - 2 + 16
  })

  it('throws when the day count does not match the lists', () => {
    const bad = small()
    bad.days = 20
    expect(() => buildWeather(bad)).toThrow()
  })

  it('works on the real weather.json', () => {
    const file = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/data/weather.json'), 'utf-8'),
    ) as WeatherFile
    const w = buildWeather(file)
    expect(w.days).toBe(2557)
    expect(w.rain14.length).toBe(2557)
    for (const v of w.rain14) expect(v).toBeGreaterThanOrEqual(0)
  })
})

// ---- 7.4a: what-if weather ----

// 16 days with a changing temperature (25, 26, ... 40) and rain 1, 2, ... 16
function varied() {
  return buildWeather({
    start: '2019-01-01',
    days: 16,
    t2m: Array.from({ length: 16 }, (_, i) => 25 + i),
    rain: Array.from({ length: 16 }, (_, i) => i + 1),
  })
}

describe('shiftWeather', () => {
  it('7.4a: with no shift the weather that was given in comes back as it is', () => {
    const w = varied()
    expect(shiftWeather(w)).toBe(w)
    expect(shiftWeather(w, 0, 1)).toBe(w)
  })

  it('7.4a: a temperature shift adds the same number of degrees to every day', () => {
    const w = shiftWeather(varied(), 2, 1)
    for (let i = 0; i < 16; i++) expect(w.t2m[i]).toBeCloseTo(25 + i + 2, 10)
  })

  it('7.4a: a temperature shift leaves the rain and the 14-day rain sums alone', () => {
    const before = varied()
    const w = shiftWeather(before, 2, 1)
    expect(Array.from(w.rain)).toEqual(Array.from(before.rain))
    expect(Array.from(w.rain14)).toEqual(Array.from(before.rain14))
  })

  it('7.4a: a cooler weather (negative shift) subtracts the degrees', () => {
    const w = shiftWeather(varied(), -3, 1)
    expect(w.t2m[0]).toBeCloseTo(22, 10)
    expect(w.t2m[15]).toBeCloseTo(37, 10)
  })

  it('7.4a: a rain multiplier multiplies the rain of every day', () => {
    const w = shiftWeather(varied(), 0, 1.5)
    for (let i = 0; i < 16; i++) expect(w.rain[i]).toBeCloseTo((i + 1) * 1.5, 10)
  })

  it('7.4a: a rain multiplier works out the 14-day rain sums again from the new rain', () => {
    const w = shiftWeather(varied(), 0, 2)
    expect(w.rain14[0]).toBeCloseTo(2, 10)
    expect(w.rain14[13]).toBeCloseTo(210, 10) // 2 x (1 + ... + 14)
    expect(w.rain14[14]).toBeCloseTo(238, 10) // 2 x 119
    expect(w.rain14[15]).toBeCloseTo(266, 10) // 2 x 133
  })

  it('7.4a: a rain multiplier leaves the temperature alone', () => {
    const before = varied()
    const w = shiftWeather(before, 0, 2)
    expect(Array.from(w.t2m)).toEqual(Array.from(before.t2m))
  })

  it('7.4a: a rain multiplier of 0 gives a dry record with 14-day sums of 0', () => {
    const w = shiftWeather(varied(), 0, 0)
    expect(Array.from(w.rain).every((v) => v === 0)).toBe(true)
    expect(Array.from(w.rain14).every((v) => v === 0)).toBe(true)
  })

  it('7.4a: both shifts together change both', () => {
    const w = shiftWeather(varied(), 1, 0.5)
    expect(w.t2m[3]).toBeCloseTo(25 + 3 + 1, 10)
    expect(w.rain[3]).toBeCloseTo(4 * 0.5, 10)
    expect(w.rain14[13]).toBeCloseTo(52.5, 10) // 0.5 x 105
  })

  it('7.4a: the ups and downs of the real record stay (the seasons are kept)', () => {
    const before = varied()
    const w = shiftWeather(before, 2, 1.5)
    for (let i = 1; i < 16; i++) {
      expect(w.t2m[i] - w.t2m[i - 1]).toBeCloseTo(before.t2m[i] - before.t2m[i - 1], 10)
      expect(w.rain[i] / w.rain[i - 1]).toBeCloseTo(before.rain[i] / before.rain[i - 1], 10)
    }
  })

  it('7.4a: keeps the start date and the number of days', () => {
    const w = shiftWeather(varied(), 2, 1.5)
    expect(w.start).toBe('2019-01-01')
    expect(w.days).toBe(16)
    expect(w.t2m.length).toBe(16)
    expect(w.rain.length).toBe(16)
    expect(w.rain14.length).toBe(16)
  })

  it('7.4a: does not change the weather that is given in', () => {
    const before = varied()
    const t2m = Array.from(before.t2m)
    const rain = Array.from(before.rain)
    const rain14 = Array.from(before.rain14)
    shiftWeather(before, 3, 2)
    expect(Array.from(before.t2m)).toEqual(t2m)
    expect(Array.from(before.rain)).toEqual(rain)
    expect(Array.from(before.rain14)).toEqual(rain14)
  })

  it('7.4a: gives new arrays, so the shifted weather does not share memory with the original', () => {
    const before = varied()
    const w = shiftWeather(before, 1, 2)
    expect(w.t2m).not.toBe(before.t2m)
    expect(w.rain).not.toBe(before.rain)
    expect(w.rain14).not.toBe(before.rain14)
  })

  it('7.4a: works on the real weather.json (+2 degrees, rain x1.5)', () => {
    const file = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/data/weather.json'), 'utf-8'),
    ) as WeatherFile
    const real = buildWeather(file)
    const w = shiftWeather(real, 2, 1.5)
    expect(w.days).toBe(2557)
    expect(w.t2m.length).toBe(2557)
    expect(w.rain14.length).toBe(2557)
    expect(w.t2m[1000]).toBeCloseTo(real.t2m[1000] + 2, 10)
    expect(w.rain[1000]).toBeCloseTo(real.rain[1000] * 1.5, 10)
    expect(w.rain14[1000]).toBeCloseTo(real.rain14[1000] * 1.5, 8)
    for (const v of w.rain14) expect(v).toBeGreaterThanOrEqual(0)
  })
})