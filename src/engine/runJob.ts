// One run request, handled the same way inside the worker and inside tests.
// The worker file (next step) only receives messages, calls runJob and posts the replies.
// Cancel is done by the app: it stops the worker, and the next run starts a fresh one.

import type { World } from './population'
import type { Weather } from './weather'
import type { PolicyFile } from './policyData'
import type { Params } from './params'
import type { RunResult } from './run'
import { buildPolicyArrays } from './policyData'
import { runSimulation } from './run'
import { shiftWeather } from './weather'

// App -> worker
export interface RunRequest {
  type: 'run'
  id: number // the app numbers its runs so it can tell the replies apart
  params: Params // all slider values (the copy the person has changed)
  seed: number // whole number; a different seed gives a different run
  cleaningIntervalDays?: number // same for every municipality; 0 = no cleaning; leave out to use policy.json
  foggingOn?: boolean // default true; false = no fogging at all
  foggingTrigger?: number // reported cases in 7 days, same for every municipality; leave out to use policy.json
  // Per municipality (7.2a): one entry for each municipality, in world order (World.municipalities).
  // A list wins over the one-value field above it; leave a list out to use the one-value field.
  cleaningIntervalsByMunicipality?: number[] // days between cleanings; 0 = no cleaning
  complianceByMunicipality?: number[] // share of due households that really clean, 0 to 1
  foggingTriggersByMunicipality?: number[] // reported cases in 7 days needed to fog
  // What-if weather (7.4a): laid over the real weather record. Leave both out (or 0 and 1)
  // for the real weather. The warm-up before the record uses the shifted weather too.
  temperatureShiftC?: number // degrees added to the temperature of every day (negative = cooler)
  rainMultiplier?: number // every day's rain is multiplied by this; 0 or more, 1 = real rain
}

// Worker -> app
export interface ProgressReply {
  type: 'progress'
  id: number
  daysDone: number
  totalDays: number
}
export interface DoneReply {
  type: 'done'
  id: number
  seconds: number // how long the run took
  result: RunResult
}
export interface ErrorReply {
  type: 'error'
  id: number
  message: string
}
export type WorkerReply = ProgressReply | DoneReply | ErrorReply

// The data the worker loads once and keeps for every run.
export interface EngineData {
  world: World
  weather: Weather
  policyFile: PolicyFile
}

// Returns a plain-language problem with one per-municipality list, or null when it is fine.
function checkList(
  name: string,
  list: number[] | undefined,
  municipalityCount: number | undefined,
  isValid: (value: number) => boolean,
  rule: string,
): string | null {
  if (list === undefined) return null
  if (!Array.isArray(list)) return `${name} must be a list`
  if (municipalityCount !== undefined && list.length !== municipalityCount) {
    return `${name} must have one entry for each of the ${municipalityCount} municipalities`
  }
  if (!list.every(isValid)) return `${name} ${rule}`
  return null
}

// Returns a plain-language problem with the request, or null when it is fine.
// `municipalityCount` (optional) is how many municipalities the world has; with it, a
// per-municipality list of any other length is refused.
export function checkRequest(req: RunRequest, municipalityCount?: number): string | null {
  if (!Number.isInteger(req.seed)) return 'seed must be a whole number'
  if (!(req.params.compliance >= 0 && req.params.compliance <= 1)) {
    return 'compliance must be between 0 and 1'
  }
  const interval = req.cleaningIntervalDays
  if (interval !== undefined && !(Number.isInteger(interval) && interval >= 0)) {
    return 'cleaning interval must be a whole number of days, 0 or more'
  }
  const trigger = req.foggingTrigger
  if (trigger !== undefined && !(Number.isInteger(trigger) && trigger >= 0)) {
    return 'fogging trigger must be a whole number, 0 or more'
  }
  const shift = req.temperatureShiftC
  if (shift !== undefined && !(typeof shift === 'number' && Number.isFinite(shift))) {
    return 'temperature shift must be a number'
  }
  const rainFactor = req.rainMultiplier
  if (
    rainFactor !== undefined &&
    !(typeof rainFactor === 'number' && Number.isFinite(rainFactor) && rainFactor >= 0)
  ) {
    return 'rain multiplier must be a number, 0 or more'
  }
  return (
    checkList(
      'cleaning intervals by municipality',
      req.cleaningIntervalsByMunicipality,
      municipalityCount,
      (v) => Number.isInteger(v) && v >= 0,
      'must be whole numbers of days, 0 or more',
    ) ??
    checkList(
      'compliance by municipality',
      req.complianceByMunicipality,
      municipalityCount,
      (v) => v >= 0 && v <= 1,
      'must be between 0 and 1',
    ) ??
    checkList(
      'fogging triggers by municipality',
      req.foggingTriggersByMunicipality,
      municipalityCount,
      (v) => Number.isInteger(v) && v >= 0,
      'must be whole numbers, 0 or more',
    )
  )
}

// The memory blocks inside a result (15 of them). Handing these over (instead of copying them)
// makes sending a result back from the worker instant.
export function transferables(r: RunResult): ArrayBuffer[] {
  const arrays = [
    r.adults, r.immatures, r.infectiousAdults, r.cleanings, r.newInfections, r.imported,
    r.susceptible, r.exposed, r.infectious, r.recovered,
    r.biteInfections, r.onsets, r.fogged, r.foggingRounds,
    r.householdStates,
  ]
  return arrays.map((a) => a.buffer as ArrayBuffer)
}

// Runs one request. Everything goes out through `post`: progress messages while it runs,
// then one `done` (with the result handed over) or one `error`.
export function runJob(
  data: EngineData,
  request: RunRequest,
  post: (reply: WorkerReply, transfer?: ArrayBuffer[]) => void,
): void {
  const id = request.id
  try {
    const problem = checkRequest(request, data.world.municipalities.length)
    if (problem) {
      post({ type: 'error', id, message: problem })
      return
    }

    // fogging off means nobody is reached; the request's own params are left alone
    const params: Params =
      request.foggingOn === false ? { ...request.params, fogCoverage: 0 } : request.params

    // order of the settings: policy.json, then the one-value fields, then the per-municipality lists
    const policy = buildPolicyArrays(data.world, data.policyFile)
    const householdMunicipality = data.world.householdMunicipality
    const households = policy.intervals.length

    if (request.cleaningIntervalDays !== undefined) {
      policy.intervals.fill(request.cleaningIntervalDays)
    }
    const intervalList = request.cleaningIntervalsByMunicipality
    if (intervalList !== undefined) {
      for (let h = 0; h < households; h++) {
        policy.intervals[h] = intervalList[householdMunicipality[h]]
      }
    }

    if (request.foggingTrigger !== undefined) {
      policy.foggingTrigger.fill(request.foggingTrigger)
    }
    const triggerList = request.foggingTriggersByMunicipality
    if (triggerList !== undefined) {
      policy.foggingTrigger.set(triggerList)
    }

    const compliance = new Float64Array(households).fill(params.compliance)
    const complianceList = request.complianceByMunicipality
    if (complianceList !== undefined) {
      for (let h = 0; h < households; h++) {
        compliance[h] = complianceList[householdMunicipality[h]]
      }
    }

    // what-if weather (7.4a): a shifted copy; the weather the worker keeps is left alone,
    // and with no shift this is the same object, so the run is as before
    const weather = shiftWeather(data.weather, request.temperatureShiftC, request.rainMultiplier)

    const t0 = performance.now()
    const result = runSimulation(
      data.world, weather, policy, data.policyFile.centroids, compliance, params, request.seed,
      (daysDone, totalDays) => post({ type: 'progress', id, daysDone, totalDays }),
    )
    const seconds = (performance.now() - t0) / 1000
    post({ type: 'done', id, seconds, result }, transferables(result))
  } catch (error) {
    post({ type: 'error', id, message: error instanceof Error ? error.message : String(error) })
  }
}