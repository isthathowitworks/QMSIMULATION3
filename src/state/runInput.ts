// Turns the control values into one run request for the worker.
// "runs" is not used here: averaging several runs comes in a later step.

import type { Params } from '../engine/params'
import type { RunInput } from '../worker/runClient'
import type { AdvancedSettings } from './advancedSettings'
import type { PolicyControls } from './policyControls'

// `base` is the engine settings (starting positions with settings.json laid over them).
// The compliance slider replaces the base compliance; the base object is left unchanged.
// With per-municipality entries (7.2b) they go out as three lists, one entry for each
// municipality in world order; the engine lets a list win over the one-value field.
// With `advanced` (7.3b) the immature removal share, the fogging strength and the surge
// switch replace the base values of cleanKill, fogKill and importSurgeOn. The seed is not
// taken from `advanced`: the caller gives it in as `seed`.
// With `advanced` the what-if weather (7.4b) goes out too, as temperatureShiftC and
// rainMultiplier; without it no weather fields are sent and the engine uses the real weather.
export function buildRunInput(
  controls: PolicyControls,
  base: Params,
  seed: number,
  advanced?: AdvancedSettings,
): RunInput {
  const params: Params = { ...base, compliance: controls.compliance }
  if (advanced !== undefined) {
    params.cleanKill = advanced.immatureRemoval
    params.fogKill = advanced.foggingStrength
    params.importSurgeOn = advanced.surgeOn
  }
  const input: RunInput = {
    params,
    seed,
    cleaningIntervalDays: controls.cleaningInterval,
    foggingOn: controls.foggingOn,
    foggingTrigger: controls.foggingTrigger,
  }
  if (advanced !== undefined) {
    input.temperatureShiftC = advanced.temperatureShiftC
    input.rainMultiplier = advanced.rainMultiplier
  }
  const rows = controls.perMunicipality
  if (rows !== undefined && rows.length > 0) {
    input.cleaningIntervalsByMunicipality = rows.map((row) => row.cleaningInterval)
    input.complianceByMunicipality = rows.map((row) => row.compliance)
    input.foggingTriggersByMunicipality = rows.map((row) => row.foggingTrigger)
  }
  return input
}