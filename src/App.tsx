import { useState } from 'react'
import { DEFAULT_CONTROLS } from './state/policyControls'
import type { PolicyControls } from './state/policyControls'
import { municipalityPeople } from './state/municipalities'
import { useMapData } from './state/useMapData'
import { useRunController } from './state/useRunController'
import ControlPanel from './ui/controls/ControlPanel.tsx'
import ResultsNote from './ui/run/ResultsNote.tsx'
import ResultsPanel from './ui/run/ResultsPanel.tsx'
import RunPanel from './ui/run/RunPanel.tsx'

function App() {
  const [controls, setControls] = useState<PolicyControls>(DEFAULT_CONTROLS)
  const { state, start, cancel } = useRunController(import.meta.env.BASE_URL)
  const mapState = useMapData(import.meta.env.BASE_URL)

  // Municipality names in world order, for the per-municipality table. Until the population
  // file has loaded there are no names, so the switch and the table are not shown.
  const municipalityNames =
    mapState.status === 'ready' ? municipalityPeople(mapState.files.population).names : undefined

  return (
    <main className="app">
      <h1>Dengue policy simulator</h1>
      <ResultsNote kind="always" />
      <ControlPanel
        controls={controls}
        onChange={setControls}
        municipalityNames={municipalityNames}
      />
      <RunPanel
        status={state.status}
        phase={state.phase}
        daysDone={state.daysDone}
        totalDays={state.totalDays}
        message={state.message}
        onRun={() => start(controls)}
        onCancel={cancel}
      />
      <ResultsPanel comparison={state.comparison} mapState={mapState} />
    </main>
  )
}

export default App