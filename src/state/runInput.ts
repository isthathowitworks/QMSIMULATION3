// Turns the control values into one run request for the worker.
// "runs" is not used here: averaging several runs comes in a later step.

import type { Params } from '../engine/params'
import type { RunInput } from '../worker/runClient'
import type { PolicyControls } from './policyControls'

// `base` is the engine settings (starting positions with settings.json laid over them).
// The compliance slider replaces the base compliance; the base object is left unchanged.
// With per-municipality entries (7.2b) they go out as three lists, one entry for each
// municipality in world order; the engine lets a list win over the one-value field.
export function buildRunInput(controls: PolicyControls, base: Params, seed: number): RunInput {
  const input: RunInput = {
    params: { ...base, compliance: controls.compliance },
    seed,
    cleaningIntervalDays: controls.cleaningInterval,
    foggingOn: controls.foggingOn,
    foggingTrigger: controls.foggingTrigger,
  }
  const rows = controls.perMunicipality
  if (rows !== undefined && rows.length > 0) {
    input.cleaningIntervalsByMunicipality = rows.map((row) => row.cleaningInterval)
    input.complianceByMunicipality = rows.map((row) => row.compliance)
    input.foggingTriggersByMunicipality = rows.map((row) => row.foggingTrigger)
  }
  return input
}