// Gives the page one run controller and re-renders it when the run state changes.
// The real worker is only started when a run starts, not when the page loads.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { createSimWorker } from '../worker/workerFactory'
import { createRunClient } from '../worker/runClient'
import type { AdvancedSettings } from './advancedSettings'
import { randomSeed } from './advancedSettings'
import type { PolicyControls } from './policyControls'
import { loadParams } from './loadParams'
import { createRunController } from './runController'
import type { RunState } from './runController'

export interface UseRunController {
  state: RunState
  // `advanced` (7.3b) is optional: with it the run uses its seed, immature removal share,
  // fogging strength and surge switch.
  start: (controls: PolicyControls, advanced?: AdvancedSettings) => void
  cancel: () => void
}

// `baseUrl` is import.meta.env.BASE_URL, given in by App.tsx.
export function useRunController(baseUrl: string): UseRunController {
  const [controller] = useState(() =>
    createRunController(createRunClient(createSimWorker), () => loadParams(baseUrl), () => randomSeed()),
  )
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState)

  // leaving the page stops a run that is still going
  useEffect(() => () => controller.cancel(), [controller])

  return {
    state,
    start: (controls, advanced) => {
      void controller.start(controls, advanced)
    },
    cancel: () => controller.cancel(),
  }
}