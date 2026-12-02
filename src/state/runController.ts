// Holds the state of one run for the page (idle, running, done, cancelled, error),
// loads the settings once, builds the requests and calls the run client.
// A run is two engine runs with the same seed: the "do nothing" baseline (no cleaning,
// no fogging), which is kept and reused while the controls change, and the policy run.
// The baseline is run again when the seed, the surge switch (7.3b) or either of the two
// what-if weather values (7.4b) changes, because those change a run with no cleaning and
// no fogging too. Both runs always get the same weather.
// No React and no browser code in here, so a test can give in a fake client.

import type { Params } from '../engine/params'
import type { DoneReply } from '../engine/runJob'
import type { RunClient } from '../worker/runClient'
import { RunCancelled } from '../worker/runClient'
import type { AdvancedSettings } from './advancedSettings'
import { DEFAULT_RAIN_MULTIPLIER, DEFAULT_TEMPERATURE_SHIFT } from './advancedSettings'
import type { Comparison } from './curve'
import { compareRuns } from './curve'
import type { PolicyControls } from './policyControls'
import { withoutOverrides } from './policyControls'
import { buildRunInput } from './runInput'

export type RunStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error'
export type RunPhase = 'baseline' | 'policy'

export interface RunState {
  status: RunStatus
  daysDone: number
  totalDays: number
  phase: RunPhase | null // which of the two runs is going while status is running
  message?: string
  result: DoneReply | null // the policy run
  comparison: Comparison | null // policy against the "do nothing" baseline
}

export interface RunController {
  getState(): RunState
  subscribe(listener: () => void): () => void
  // `advanced` (7.3b) is optional: with it the run uses its seed, immature removal share,
  // fogging strength, surge switch and (7.4b) what-if weather; without it the controller
  // keeps its own seed and the real weather.
  start(controls: PolicyControls, advanced?: AdvancedSettings): Promise<void>
  cancel(): void
}

const IDLE: RunState = { status: 'idle', daysDone: 0, totalDays: 0, phase: null, result: null, comparison: null }

export function createRunController(
  client: RunClient,
  loadBase: () => Promise<Params>,
  makeSeed: () => number,
): RunController {
  let state: RunState = IDLE
  let base: Params | null = null
  let ownSeed: number | null = null // made on the first start without advanced settings and kept
  let baseline: DoneReply | null = null // the "do nothing" run
  let baselineKey: string | null = null // the seed, surge switch and weather the baseline was run with
  let token = 0 // a start or a cancel makes older runs stale
  const listeners = new Set<() => void>()

  // a new object each time, so the page can see that something changed
  function setState(next: RunState): void {
    state = next
    for (const listener of [...listeners]) listener()
  }

  return {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    async start(controls, advanced) {
      if (state.status === 'running') return
      const mine = ++token
      setState({ status: 'running', daysDone: 0, totalDays: 0, phase: null, result: null, comparison: null })
      try {
        base ??= await loadBase()
        if (mine !== token) return

        let runSeed: number
        if (advanced !== undefined) {
          runSeed = advanced.seed
        } else {
          ownSeed ??= makeSeed()
          runSeed = ownSeed
        }
        // the baseline stays valid for the same seed, the same surge switch and the same weather
        const surgeOn = advanced?.surgeOn ?? base.importSurgeOn
        const temperatureShift = advanced?.temperatureShiftC ?? DEFAULT_TEMPERATURE_SHIFT
        const rainMultiplier = advanced?.rainMultiplier ?? DEFAULT_RAIN_MULTIPLIER
        const key = `${runSeed}|${surgeOn}|${temperatureShift}|${rainMultiplier}`

        const onProgress = (daysDone: number, totalDays: number) => {
          if (mine === token) setState({ ...state, daysDone, totalDays })
        }

        let reference = baselineKey === key ? baseline : null
        if (reference === null) {
          setState({ ...state, phase: 'baseline', daysDone: 0, totalDays: 0 })
          // the baseline ignores every per-municipality entry (7.2b), so it stays valid while they change
          const doNothing: PolicyControls = { ...withoutOverrides(controls), cleaningInterval: 0, foggingOn: false }
          reference = await client.run(buildRunInput(doNothing, base, runSeed, advanced), onProgress)
          if (mine !== token) return
          baseline = reference
          baselineKey = key
        }

        setState({ ...state, phase: 'policy', daysDone: 0, totalDays: 0 })
        const reply = await client.run(buildRunInput(controls, base, runSeed, advanced), onProgress)
        if (mine !== token) return
        const comparison = compareRuns(reference.result, reply.result)
        setState({ ...state, status: 'done', phase: null, result: reply, comparison })
      } catch (error) {
        if (mine !== token) return
        if (error instanceof RunCancelled) {
          setState({ ...state, status: 'cancelled', phase: null })
        } else {
          const message = error instanceof Error ? error.message : String(error)
          setState({ ...state, status: 'error', phase: null, message })
        }
      }
    },

    cancel() {
      if (state.status !== 'running') return
      token++
      client.cancel()
      setState({ ...state, status: 'cancelled', phase: null })
    },
  }
}