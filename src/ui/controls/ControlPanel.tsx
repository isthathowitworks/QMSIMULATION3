import type { PolicyControls } from '../../state/policyControls'
import {
  CLEANING_PRESETS,
  MAX_RUNS,
  applyPreset,
  clampControls,
  matchingPreset,
  setMunicipality,
  withSameValueForAll,
  withoutOverrides,
} from '../../state/policyControls'
import type { MunicipalityPolicy } from '../../state/policyControls'
import './ControlPanel.css'

interface Props {
  controls: PolicyControls
  onChange: (next: PolicyControls) => void
  // Municipality names in world order (7.2c). Without them there is no per-municipality table.
  municipalityNames?: string[]
}

function intervalLabel(days: number): string {
  if (days <= 0) return 'No cleaning'
  if (days === 1) return 'Every day'
  return `Every ${days} days`
}

export default function ControlPanel({ controls, onChange, municipalityNames }: Props) {
  const set = (change: Partial<PolicyControls>) =>
    onChange(clampControls({ ...controls, ...change }))
  const active = matchingPreset(controls)
  const percent = Math.round(controls.compliance * 100)

  const names = municipalityNames ?? []
  const hasNames = names.length > 0
  const hasEntries = Array.isArray(controls.perMunicipality) && controls.perMunicipality.length > 0
  const perMode = hasNames && hasEntries

  // The value a row shows: its own entry, or the main value if the entry is missing.
  const rowValues = (index: number): MunicipalityPolicy => {
    const own = controls.perMunicipality?.[index]
    return {
      cleaningInterval: own?.cleaningInterval ?? controls.cleaningInterval,
      compliance: own?.compliance ?? controls.compliance,
      foggingTrigger: own?.foggingTrigger ?? controls.foggingTrigger,
    }
  }

  const setRow = (index: number, change: Partial<MunicipalityPolicy>) =>
    onChange(setMunicipality(controls, index, change, names.length))

  const anyAboveEstimate =
    perMode && names.some((_, i) => Math.round(rowValues(i).compliance * 100) > 50)

  return (
    <section className="controls" aria-label="Policy controls">
      <h2>Policy</h2>

      {hasNames && (
        <div className="presets" role="group" aria-label="Policy mode">
          <button
            type="button"
            className={perMode ? 'preset' : 'preset active'}
            aria-pressed={!perMode}
            onClick={() => onChange(withoutOverrides(controls))}
          >
            One value for all
          </button>
          <button
            type="button"
            className={perMode ? 'preset active' : 'preset'}
            aria-pressed={perMode}
            onClick={() => {
              if (!perMode) onChange(withSameValueForAll(controls, names.length))
            }}
          >
            Per municipality
          </button>
        </div>
      )}

      {!hasNames && hasEntries && (
        <>
          <p className="hint">
            Each municipality has its own values, but the municipality names are not available, so
            the table cannot be shown.
          </p>
          <button type="button" className="preset" onClick={() => onChange(withoutOverrides(controls))}>
            Back to one value for all
          </button>
        </>
      )}

      {!perMode && (
        <>
          <div className="presets">
            {CLEANING_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={active?.id === p.id ? 'preset active' : 'preset'}
                aria-pressed={active?.id === p.id}
                onClick={() => onChange(applyPreset(controls, p))}
              >
                {p.label}
              </button>
            ))}
          </div>

          <label className="control">
            <span>
              Cleaning interval: <strong>{intervalLabel(controls.cleaningInterval)}</strong>
            </span>
            <input
              type="range"
              min={0}
              max={30}
              step={1}
              value={controls.cleaningInterval}
              onChange={(e) => set({ cleaningInterval: Number(e.target.value) })}
            />
          </label>

          <label className="control">
            <span>
              Household compliance: <strong>{`${percent}%`}</strong>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={percent}
              onChange={(e) => set({ compliance: Number(e.target.value) / 100 })}
            />
          </label>
          {percent > 50 && (
            <p className="hint">
              Above the PHO estimate of 26-50%. This is a hypothetical value.
            </p>
          )}
        </>
      )}

      <label className="control inline">
        <input
          type="checkbox"
          checked={controls.foggingOn}
          onChange={(e) => set({ foggingOn: e.target.checked })}
        />
        <span>Fogging</span>
      </label>

      {!perMode && (
        <label className={controls.foggingOn ? 'control' : 'control off'}>
          <span>
            Fogging trigger:{' '}
            <strong>
              {`${controls.foggingTrigger} reported ${controls.foggingTrigger === 1 ? 'case' : 'cases'} in 7 days`}
            </strong>
          </span>
          <input
            type="range"
            min={1}
            max={20}
            step={1}
            value={controls.foggingTrigger}
            disabled={!controls.foggingOn}
            onChange={(e) => set({ foggingTrigger: Number(e.target.value) })}
          />
        </label>
      )}

      {perMode && (
        <>
          <p className="hint">
            Cleaning interval 0 means no cleaning. Fogging on or off applies to the whole province.
          </p>

          <div className="muni-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Municipality</th>
                  <th scope="col">Cleaning (days)</th>
                  <th scope="col">Compliance (%)</th>
                  <th scope="col">Fogging trigger</th>
                </tr>
              </thead>
              <tbody>
                {names.map((name, i) => {
                  const row = rowValues(i)
                  return (
                    <tr key={name}>
                      <th scope="row">{name}</th>
                      <td>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          step={1}
                          aria-label={`${name}: cleaning interval in days`}
                          value={row.cleaningInterval}
                          onChange={(e) => setRow(i, { cleaningInterval: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          aria-label={`${name}: household compliance in percent`}
                          value={Math.round(row.compliance * 100)}
                          onChange={(e) => setRow(i, { compliance: Number(e.target.value) / 100 })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          step={1}
                          aria-label={`${name}: fogging trigger in reported cases in 7 days`}
                          value={row.foggingTrigger}
                          disabled={!controls.foggingOn}
                          onChange={(e) => setRow(i, { foggingTrigger: Number(e.target.value) })}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {anyAboveEstimate && (
            <p className="hint">
              A compliance above 50% is above the PHO estimate of 26-50%. This is a hypothetical
              value.
            </p>
          )}

          <button
            type="button"
            className="preset"
            onClick={() => onChange(withSameValueForAll(controls, names.length))}
          >
            {`Reset every row to the main values (${intervalLabel(controls.cleaningInterval)}, ${percent}%, trigger ${controls.foggingTrigger})`}
          </button>
        </>
      )}

      <label className="control inline">
        <span>Number of runs</span>
        <input
          type="number"
          min={1}
          max={MAX_RUNS}
          step={1}
          value={controls.runs}
          onChange={(e) => set({ runs: Number(e.target.value) })}
        />
      </label>
    </section>
  )
}