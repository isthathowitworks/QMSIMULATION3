import { useState } from 'react'
import type { AdvancedSettings } from '../../state/advancedSettings'
import { MAX_SEED, clampAdvanced, defaultAdvanced, randomSeed } from '../../state/advancedSettings'
import './AdvancedPanel.css'

interface Props {
  advanced: AdvancedSettings
  onChange: (next: AdvancedSettings) => void
}

interface Choice {
  label: string
  value: number
}

// The weather scenario (7.4c) as plain words on one row. Normal is the real weather and the
// starting position. The page only sets the rain; the temperature shift stays 0.
const WEATHER_CHOICES: Choice[] = [
  { label: 'Sunny and dry', value: 0.7 },
  { label: 'Normal', value: 1 },
  { label: 'Rainy', value: 1.5 },
]

function isChosen(current: number, option: number): boolean {
  return Math.abs(current - option) < 1e-9
}

// The advanced assumptions (7.3, 7.4): a closed block under the main controls. It draws what it is
// given; the page holds the values (7.3d). Every change is clamped before it goes out.
export default function AdvancedPanel({ advanced, onChange }: Props) {
  // True while the seed box is empty: an empty box must stay empty while the person types
  // (an empty box is not the seed 0). False means the box shows the seed of the settings.
  const [emptySeedBox, setEmptySeedBox] = useState<boolean>(false)

  const set = (change: Partial<AdvancedSettings>) =>
    onChange(clampAdvanced({ ...advanced, ...change }))
  const removalPercent = Math.round(advanced.immatureRemoval * 100)
  const strengthPercent = Math.round(advanced.foggingStrength * 100)

  const changeSeed = (text: string) => {
    if (text === '') {
      // the seed of the settings stays as it is until a number is typed
      setEmptySeedBox(true)
      return
    }
    setEmptySeedBox(false)
    set({ seed: Number(text) })
  }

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

        <div className="weather-group" role="group" aria-label="Weather scenario">
          <span className="weather-label">Weather scenario</span>
          <div className="weather-choices">
            {WEATHER_CHOICES.map((choice) => {
              const chosen = isChosen(advanced.rainMultiplier, choice.value)
              return (
                <button
                  key={choice.label}
                  type="button"
                  className={chosen ? 'choice choice-on' : 'choice'}
                  aria-pressed={chosen}
                  onClick={() => set({ rainMultiplier: choice.value })}
                >
                  {choice.label}
                </button>
              )
            })}
          </div>
        </div>
        <p className="hint">
          Normal is the real 2019 to 2025 weather. Sunny and dry means 30% less rain and Rainy means
          50% more rain. The wet and dry seasons stay. A weather scenario is a what-if, an assumption
          and not a forecast. Changing it runs the do-nothing run again.
        </p>

        <label className="control inline">
          <span>Seed</span>
          <input
            type="number"
            min={0}
            max={MAX_SEED}
            step={1}
            value={emptySeedBox ? '' : advanced.seed}
            onChange={(e) => changeSeed(e.target.value)}
            onBlur={() => setEmptySeedBox(false)}
          />
        </label>
        <p className="hint">
          The same seed gives the same run. A different seed gives a different run, and the do-nothing
          run is done again.
        </p>

        <button
          type="button"
          className="preset"
          onClick={() => {
            setEmptySeedBox(false)
            onChange(defaultAdvanced(randomSeed()))
          }}
        >
          Reset to the starting position (new random seed)
        </button>
      </div>
    </details>
  )
}