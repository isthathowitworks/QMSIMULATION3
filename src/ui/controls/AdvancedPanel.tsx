import type { AdvancedSettings } from '../../state/advancedSettings'
import {
  MAX_SEED,
  clampAdvanced,
  defaultAdvanced,
  randomSeed,
} from '../../state/advancedSettings'
import './AdvancedPanel.css'

interface Props {
  advanced: AdvancedSettings
  onChange: (next: AdvancedSettings) => void
}

// The advanced assumptions (7.3): a closed block under the main controls. It draws what it is
// given; the page holds the values (7.3d). Every change is clamped before it goes out.
export default function AdvancedPanel({ advanced, onChange }: Props) {
  const set = (change: Partial<AdvancedSettings>) =>
    onChange(clampAdvanced({ ...advanced, ...change }))
  const removalPercent = Math.round(advanced.immatureRemoval * 100)
  const strengthPercent = Math.round(advanced.foggingStrength * 100)

  return (
    <details className="advanced">
      <summary>Advanced assumptions</summary>

      <div className="advanced-body">
        <label className="control">
          <span>
            Immature mosquitoes removed when a household cleans: <strong>{`${removalPercent}%`}</strong>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={removalPercent}
            onChange={(e) => set({ immatureRemoval: Number(e.target.value) / 100 })}
          />
        </label>

        <label className="control">
          <span>
            Fogging strength (adult mosquitoes killed in a fogged household):{' '}
            <strong>{`${strengthPercent}%`}</strong>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={strengthPercent}
            onChange={(e) => set({ foggingStrength: Number(e.target.value) / 100 })}
          />
        </label>
        <p className="hint">
          Fogging strength is a placeholder assumption, not a PHO number. Fogging on or off is set
          in the policy controls above.
        </p>

        <label className="control inline">
          <input
            type="checkbox"
            checked={advanced.surgeOn}
            onChange={(e) => set({ surgeOn: e.target.checked })}
          />
          <span>2019 imported-case surge (weeks 30 to 44)</span>
        </label>

        <label className="control inline">
          <span>Seed</span>
          <input
            type="number"
            min={0}
            max={MAX_SEED}
            step={1}
            value={advanced.seed}
            onChange={(e) => set({ seed: Number(e.target.value) })}
          />
        </label>
        <p className="hint">
          The same seed gives the same run. A different seed gives a different run, and the do-nothing
          run is done again.
        </p>

        <button type="button" className="preset" onClick={() => onChange(defaultAdvanced(randomSeed()))}>
          Reset to the starting position (new random seed)
        </button>
      </div>
    </details>
  )
}