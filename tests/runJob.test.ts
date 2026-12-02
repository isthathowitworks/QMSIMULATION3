import { describe, it, expect } from 'vitest'
import type { World } from '../src/engine/population'
import type { Weather } from '../src/engine/weather'
import type { PolicyFile } from '../src/engine/policyData'
import { DEFAULT_PARAMS } from '../src/engine/params'
import type { Params } from '../src/engine/params'
import { SNAPSHOT_EVERY } from '../src/engine/run'
import { checkRequest, runJob } from '../src/engine/runJob'
import type { EngineData, RunRequest, WorkerReply, DoneReply, ProgressReply } from '../src/engine/runJob'

const HOUSEHOLDS = 40
const SIZE = 4
const PEOPLE = HOUSEHOLDS * SIZE
const DAYS = 90
const M = 2

// A small stand-in world: two municipalities with 20 households each.
function makeWorld(): World {
  const householdMunicipality = new Int32Array(HOUSEHOLDS)
  const householdSize = new Uint8Array(HOUSEHOLDS).fill(SIZE)
  const householdFirstPerson = new Int32Array(HOUSEHOLDS)
  const householdBarangay = new Int32Array(HOUSEHOLDS)
  for (let h = 0; h < HOUSEHOLDS; h++) {
    householdMunicipality[h] = h < HOUSEHOLDS / 2 ? 0 : 1
    householdFirstPerson[h] = h * SIZE
  }
  const personHousehold = new Int32Array(PEOPLE)
  for (let p = 0; p < PEOPLE; p++) personHousehold[p] = Math.floor(p / SIZE)
  return {
    municipalities: ['A', 'B'],
    barangays: ['a1', 'b1'],
    householdMunicipality,
    householdBarangay,
    householdFirstPerson,
    householdSize,
    personHousehold,
    personState: new Uint8Array(PEOPLE),
  } as unknown as World
}

const weather: Weather = {
  start: '2019-01-01',
  days: DAYS,
  t2m: new Float64Array(DAYS).fill(28),
  rain: new Float64Array(DAYS).fill(7),
  rain14: new Float64Array(DAYS).fill(100),
}

const policyFile: PolicyFile = {
  municipalities: [
    { municipality: 'A', wasteCollectionIntervalDays: 7, foggingTriggerCases: 1 },
    { municipality: 'B', wasteCollectionIntervalDays: 7, foggingTriggerCases: 1 },
  ],
  centroids: {
    A: { lon: 123.0, lat: 14.0 },
    B: { lon: 123.2, lat: 14.1 },
  },
}

const data: EngineData = { world: makeWorld(), weather, policyFile }

// About 3 imported infections per day, so cases appear and fogging can trigger.
const IMPORTS: Partial<Params> = {
  seedInfected: 0,
  importPerDayPer100k: 200,
  importSurgeOn: false,
}

function request(overrides: Partial<RunRequest> = {}, params: Partial<Params> = {}): RunRequest {
  return {
    type: 'run',
    id: 7,
    params: { ...DEFAULT_PARAMS, spinupDays: 20, ...params },
    seed: 1,
    ...overrides,
  }
}

function run(req: RunRequest, d: EngineData = data) {
  const replies: WorkerReply[] = []
  const transfers: ArrayBuffer[][] = []
  runJob(d, req, (reply, transfer) => {
    replies.push(reply)
    if (transfer) transfers.push(transfer)
  })
  return { replies, transfers }
}

function doneOf(replies: WorkerReply[]): DoneReply {
  const found = replies.find((r): r is DoneReply => r.type === 'done')
  if (!found) throw new Error('no done reply')
  return found
}

function sum(a: ArrayLike<number>): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i]
  return s
}

describe('runJob', () => {
  it('sends progress messages, then exactly one done message, all with the run id', () => {
    const { replies } = run(request())
    expect(replies.every((r) => r.id === 7)).toBe(true)
    expect(replies.filter((r) => r.type === 'done').length).toBe(1)
    expect(replies[replies.length - 1].type).toBe('done')
    const progress = replies.filter((r): r is ProgressReply => r.type === 'progress')
    expect(progress.length).toBeGreaterThan(1)
    expect(progress[progress.length - 1]).toEqual({
      type: 'progress', id: 7, daysDone: DAYS, totalDays: DAYS,
    })
  })

  it('the done message has the time taken and a result with one entry per day', () => {
    const { replies } = run(request())
    const done = doneOf(replies)
    expect(done.seconds).toBeGreaterThanOrEqual(0)
    expect(done.result.days).toBe(DAYS)
    expect(done.result.adults.length).toBe(DAYS)
    expect(done.result.immatures.length).toBe(DAYS)
    expect(done.result.onsets.length).toBe(DAYS * M)
    expect(done.result.householdStates.length).toBe(Math.ceil(DAYS / SNAPSHOT_EVERY) * HOUSEHOLDS)
  })

  it('hands over the 15 memory blocks of the result with the done message', () => {
    const { replies, transfers } = run(request())
    const done = doneOf(replies)
    expect(transfers.length).toBe(1)
    expect(transfers[0].length).toBe(15)
    for (const b of transfers[0]) expect(b).toBeInstanceOf(ArrayBuffer)
    expect(transfers[0]).toContain(done.result.adults.buffer)
    expect(transfers[0]).toContain(done.result.immatures.buffer)
    expect(transfers[0]).toContain(done.result.onsets.buffer)
    expect(transfers[0]).toContain(done.result.biteInfections.buffer)
    expect(transfers[0]).toContain(done.result.householdStates.buffer)
  })

  it('gives the same result for the same request', () => {
    const a = doneOf(run(request({}, IMPORTS)).replies).result
    const b = doneOf(run(request({}, IMPORTS)).replies).result
    expect(Array.from(b.adults)).toEqual(Array.from(a.adults))
    expect(Array.from(b.onsets)).toEqual(Array.from(a.onsets))
  })

  it('cleaning interval 0 means nobody ever cleans; the policy file interval does clean', () => {
    const none = doneOf(run(request({ cleaningIntervalDays: 0 })).replies).result
    expect(sum(none.cleanings)).toBe(0)
    const normal = doneOf(run(request()).replies).result
    expect(sum(normal.cleanings)).toBeGreaterThan(0)
  })

  it('foggingOn false means no fogging, and the request settings are not changed', () => {
    const req = request({ foggingOn: false }, { ...IMPORTS, fogCoverage: 1 })
    const result = doneOf(run(req).replies).result
    expect(sum(result.fogged)).toBe(0)
    expect(sum(result.foggingRounds)).toBe(0)
    expect(req.params.fogCoverage).toBe(1)
  })

  it('with fogging on and cases appearing, fogging happens', () => {
    const result = doneOf(run(request({}, { ...IMPORTS, fogCoverage: 1 })).replies).result
    expect(sum(result.foggingRounds)).toBeGreaterThan(0)
  })

  it('a very high fogging trigger means no fogging even with fogging on', () => {
    const req = request({ foggingTrigger: 1000 }, { ...IMPORTS, fogCoverage: 1 })
    const result = doneOf(run(req).replies).result
    expect(sum(result.foggingRounds)).toBe(0)
  })

  // 7.2a: per-municipality lists (one entry per municipality, world order: A then B)

  // compliance 1, so every household that is due really cleans and the counts do not depend on luck
  function cleaningsOf(overrides: Partial<RunRequest>, params: Partial<Params> = {}): number {
    const req = request(overrides, { compliance: 1, ...params })
    return sum(doneOf(run(req).replies).result.cleanings)
  }

  it('7.2a a cleaning interval list of 0 and 0 means nobody cleans', () => {
    expect(cleaningsOf({ cleaningIntervalsByMunicipality: [0, 0] })).toBe(0)
  })

  it('7.2a a cleaning interval list wins over the one-value interval', () => {
    const req = { cleaningIntervalDays: 7, cleaningIntervalsByMunicipality: [0, 0] }
    expect(cleaningsOf(req)).toBe(0)
  })

  it('7.2a a cleaning interval of 0 in one municipality stops cleaning only there', () => {
    const both = cleaningsOf({ cleaningIntervalsByMunicipality: [7, 7] })
    const onlyB = cleaningsOf({ cleaningIntervalsByMunicipality: [0, 7] })
    expect(onlyB).toBeGreaterThan(0)
    expect(onlyB).toBeLessThan(both)
  })

  it('7.2a a compliance list of 0 and 0 means nobody cleans, even with an interval', () => {
    expect(cleaningsOf({ complianceByMunicipality: [0, 0] })).toBe(0)
  })

  it('7.2a a compliance of 0 in one municipality stops cleaning only there', () => {
    const both = cleaningsOf({ complianceByMunicipality: [1, 1] })
    const onlyA = cleaningsOf({ complianceByMunicipality: [1, 0] })
    expect(onlyA).toBeGreaterThan(0)
    expect(onlyA).toBeLessThan(both)
  })

  it('7.2a a fogging trigger list can stop fogging in one municipality only', () => {
    const req = request({ foggingTriggersByMunicipality: [1000, 1] }, { ...IMPORTS, fogCoverage: 1 })
    const rounds = doneOf(run(req).replies).result.foggingRounds
    expect(rounds[0]).toBe(0)
    expect(rounds[1]).toBeGreaterThan(0)
  })

  it('7.2a a fogging trigger list wins over the one-value trigger', () => {
    const req = request(
      { foggingTrigger: 1, foggingTriggersByMunicipality: [1000, 1000] },
      { ...IMPORTS, fogCoverage: 1 },
    )
    expect(sum(doneOf(run(req).replies).result.foggingRounds)).toBe(0)
  })

  it('7.2a foggingOn false still means no fogging when a trigger list is given', () => {
    const req = request(
      { foggingOn: false, foggingTriggersByMunicipality: [1, 1] },
      { ...IMPORTS, fogCoverage: 1 },
    )
    expect(sum(doneOf(run(req).replies).result.foggingRounds)).toBe(0)
  })

  it('7.2a lists with the same values as the policy file and the sliders give the same run', () => {
    const params = { ...IMPORTS, fogCoverage: 1 }
    const plain = doneOf(run(request({}, params)).replies).result
    const lists = doneOf(
      run(
        request(
          {
            cleaningIntervalsByMunicipality: [7, 7],
            complianceByMunicipality: [DEFAULT_PARAMS.compliance, DEFAULT_PARAMS.compliance],
            foggingTriggersByMunicipality: [1, 1],
          },
          params,
        ),
      ).replies,
    ).result
    expect(Array.from(lists.cleanings)).toEqual(Array.from(plain.cleanings))
    expect(Array.from(lists.onsets)).toEqual(Array.from(plain.onsets))
    expect(Array.from(lists.foggingRounds)).toEqual(Array.from(plain.foggingRounds))
    expect(Array.from(lists.adults)).toEqual(Array.from(plain.adults))
  })

  it('7.2a does not change the lists of the request', () => {
    const intervals = [0, 7]
    const compliance = [0.2, 0.9]
    const triggers = [3, 4]
    run(
      request({
        cleaningIntervalsByMunicipality: intervals,
        complianceByMunicipality: compliance,
        foggingTriggersByMunicipality: triggers,
      }),
    )
    expect(intervals).toEqual([0, 7])
    expect(compliance).toEqual([0.2, 0.9])
    expect(triggers).toEqual([3, 4])
  })

  it('7.2a checkRequest accepts a list of any length when it is not told the municipality count', () => {
    expect(checkRequest(request({ cleaningIntervalsByMunicipality: [7, 7, 7] }))).toBeNull()
  })

  it('7.2a checkRequest refuses a list of another length when it is told the municipality count', () => {
    expect(checkRequest(request({ complianceByMunicipality: [0.5] }), 2)).toEqual(expect.any(String))
    expect(checkRequest(request({ complianceByMunicipality: [0.5, 0.5] }), 2)).toBeNull()
  })

  it('7.2a the wrong-length message says how many municipalities there are', () => {
    const { replies } = run(request({ foggingTriggersByMunicipality: [1, 1, 1] }))
    expect(replies.length).toBe(1)
    expect(replies[0]).toMatchObject({
      type: 'error',
      id: 7,
      message: expect.stringContaining('2 municipalities'),
    })
  })

  const bad: [string, RunRequest][] = [
    ['compliance above 1', request({}, { compliance: 2 })],
    ['a seed that is not a whole number', request({ seed: 1.5 })],
    ['a negative cleaning interval', request({ cleaningIntervalDays: -1 })],
    ['a fogging trigger that is not a whole number', request({ foggingTrigger: 1.5 })],
    ['a cleaning interval list of the wrong length', request({ cleaningIntervalsByMunicipality: [7, 7, 7] })],
    ['a compliance list of the wrong length', request({ complianceByMunicipality: [0.5] })],
    ['a fogging trigger list of the wrong length', request({ foggingTriggersByMunicipality: [1, 1, 1] })],
    ['a negative interval in the list', request({ cleaningIntervalsByMunicipality: [-1, 7] })],
    ['an interval in the list that is not a whole number', request({ cleaningIntervalsByMunicipality: [1.5, 7] })],
    ['a compliance in the list above 1', request({ complianceByMunicipality: [1.2, 0.5] })],
    ['a compliance in the list that is not a number', request({ complianceByMunicipality: [NaN, 0.5] })],
    ['a negative trigger in the list', request({ foggingTriggersByMunicipality: [-1, 1] })],
    ['a trigger in the list that is not a whole number', request({ foggingTriggersByMunicipality: [1.5, 1] })],
    [
      'a cleaning interval list that is not a list',
      request({ cleaningIntervalsByMunicipality: 7 as unknown as number[] }),
    ],
  ]
  for (const [name, req] of bad) {
    it(`rejects ${name} with one error message and no run`, () => {
      const { replies } = run(req)
      expect(replies.length).toBe(1)
      expect(replies[0].type).toBe('error')
      expect(replies[0].id).toBe(7)
    })
  }

  it('a municipality missing from the policy file gives an error message, not a crash', () => {
    const partial: EngineData = {
      ...data,
      policyFile: { ...policyFile, municipalities: [policyFile.municipalities[0]] },
    }
    const { replies } = run(request(), partial)
    expect(replies.length).toBe(1)
    expect(replies[0]).toMatchObject({
      type: 'error',
      id: 7,
      message: expect.stringContaining('municipality "B"'),
    })
  })
})

// ---- 7.4a: what-if weather ----

describe('runJob what-if weather (7.4a)', () => {
  it('a shift of 0 and a multiplier of 1 give the same run as leaving the fields out', () => {
    const plain = doneOf(run(request({}, IMPORTS)).replies).result
    const noShift = doneOf(
      run(request({ temperatureShiftC: 0, rainMultiplier: 1 }, IMPORTS)).replies,
    ).result
    expect(Array.from(noShift.adults)).toEqual(Array.from(plain.adults))
    expect(Array.from(noShift.immatures)).toEqual(Array.from(plain.immatures))
    expect(Array.from(noShift.onsets)).toEqual(Array.from(plain.onsets))
    expect(Array.from(noShift.householdStates)).toEqual(Array.from(plain.householdStates))
  })

  it('the same what-if request gives the same run', () => {
    const req = () => request({ temperatureShiftC: 2, rainMultiplier: 1.5 }, IMPORTS)
    const a = doneOf(run(req()).replies).result
    const b = doneOf(run(req()).replies).result
    expect(Array.from(b.adults)).toEqual(Array.from(a.adults))
    expect(Array.from(b.onsets)).toEqual(Array.from(a.onsets))
  })

  it('a cooler and drier weather gives fewer adult mosquitoes than the real weather', () => {
    const real = doneOf(run(request({}, IMPORTS)).replies).result
    const coolDry = doneOf(
      run(request({ temperatureShiftC: -10, rainMultiplier: 0 }, IMPORTS)).replies,
    ).result
    expect(sum(coolDry.adults)).toBeLessThan(sum(real.adults))
  })

  it('no rain gives fewer immature mosquitoes than the real rain', () => {
    const real = doneOf(run(request({}, IMPORTS)).replies).result
    const dry = doneOf(run(request({ rainMultiplier: 0 }, IMPORTS)).replies).result
    expect(sum(dry.immatures)).toBeLessThan(sum(real.immatures))
  })

  it('a temperature shift alone changes the run', () => {
    const real = doneOf(run(request({}, IMPORTS)).replies).result
    const cooler = doneOf(run(request({ temperatureShiftC: -10 }, IMPORTS)).replies).result
    expect(Array.from(cooler.adults)).not.toEqual(Array.from(real.adults))
  })

  it('the weather the worker keeps is not changed by a what-if run', () => {
    const t2m = Array.from(data.weather.t2m)
    const rain = Array.from(data.weather.rain)
    const rain14 = Array.from(data.weather.rain14)
    const before = doneOf(run(request({}, IMPORTS)).replies).result
    run(request({ temperatureShiftC: 3, rainMultiplier: 2 }, IMPORTS))
    expect(Array.from(data.weather.t2m)).toEqual(t2m)
    expect(Array.from(data.weather.rain)).toEqual(rain)
    expect(Array.from(data.weather.rain14)).toEqual(rain14)
    const after = doneOf(run(request({}, IMPORTS)).replies).result
    expect(Array.from(after.adults)).toEqual(Array.from(before.adults))
  })

  it('does not change the request', () => {
    const req = request({ temperatureShiftC: 2, rainMultiplier: 1.5 })
    run(req)
    expect(req.temperatureShiftC).toBe(2)
    expect(req.rainMultiplier).toBe(1.5)
  })

  it('checkRequest accepts no weather fields, a cooler weather and a rain multiplier of 0', () => {
    expect(checkRequest(request())).toBeNull()
    expect(checkRequest(request({ temperatureShiftC: -3 }))).toBeNull()
    expect(checkRequest(request({ temperatureShiftC: 3, rainMultiplier: 2 }))).toBeNull()
    expect(checkRequest(request({ rainMultiplier: 0 }))).toBeNull()
  })

  it('the message for a bad temperature shift says "temperature shift"', () => {
    expect(checkRequest(request({ temperatureShiftC: NaN }))).toContain('temperature shift')
  })

  it('the message for a bad rain multiplier says "rain multiplier"', () => {
    expect(checkRequest(request({ rainMultiplier: -0.5 }))).toContain('rain multiplier')
  })

  const badWeather: [string, RunRequest][] = [
    ['a temperature shift that is not a number', request({ temperatureShiftC: NaN })],
    ['an infinite temperature shift', request({ temperatureShiftC: Infinity })],
    ['a temperature shift that is text', request({ temperatureShiftC: '2' as unknown as number })],
    ['a rain multiplier that is not a number', request({ rainMultiplier: NaN })],
    ['a negative rain multiplier', request({ rainMultiplier: -0.5 })],
    ['an infinite rain multiplier', request({ rainMultiplier: Infinity })],
    ['a rain multiplier that is text', request({ rainMultiplier: '2' as unknown as number })],
  ]
  for (const [name, req] of badWeather) {
    it(`rejects ${name} with one error message and no run`, () => {
      const { replies } = run(req)
      expect(replies.length).toBe(1)
      expect(replies[0].type).toBe('error')
      expect(replies[0].id).toBe(7)
    })
  }
})