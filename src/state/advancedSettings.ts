// The advanced assumptions of the app (7.3, 7.4) as one plain object, with their starting position.
// No React in here, so it can be tested on its own. 7.3b puts these values into the run request.

import { DEFAULT_PARAMS } from '../engine/params'

// The biggest seed: the seed is a whole number from 0 up to this.
export const MAX_SEED = 999_999_999

// The what-if weather (7.4b): the real weather is the starting position (no shift, real rain).
export const MIN_TEMPERATURE_SHIFT = -3 // degrees
export const MAX_TEMPERATURE_SHIFT = 3 // degrees
export const MIN_RAIN_MULTIPLIER = 0.5 // half of the real rain
export const MAX_RAIN_MULTIPLIER = 2 // twice the real rain
export const DEFAULT_TEMPERATURE_SHIFT = 0
export const DEFAULT_RAIN_MULTIPLIER = 1

export interface AdvancedSettings {
  immatureRemoval: number // share of immature mosquitoes removed in a cleaned household, 0 to 1 (Params.cleanKill)
  foggingStrength: number // share of adult mosquitoes killed in a fogged household, 0 to 1 (Params.fogKill); a placeholder assumption, not a PHO number
  surgeOn: boolean // the 2019 imported-case surge on or off (Params.importSurgeOn)
  seed: number // whole number, 0 to MAX_SEED; a different seed gives a different run
  temperatureShiftC: number // what-if weather: degrees added to every day's temperature, MIN_TEMPERATURE_SHIFT to MAX_TEMPERATURE_SHIFT; 0 = real weather
  rainMultiplier: number // what-if weather: every day's rain is multiplied by this, MIN_RAIN_MULTIPLIER to MAX_RAIN_MULTIPLIER; 1 = real rain
}

// A whole number from 0 up to MAX_SEED. `random` is only given in tests.
export function randomSeed(random: () => number = Math.random): number {
  return Math.min(MAX_SEED, Math.floor(random() * (MAX_SEED + 1)))
}

// The starting position, and also what the reset gives. The seed is not fixed: the caller
// gives it in (a random one at first, and a new random one for the reset).
export function defaultAdvanced(seed: number): AdvancedSettings {
  return clampAdvanced({
    immatureRemoval: DEFAULT_PARAMS.cleanKill,
    foggingStrength: DEFAULT_PARAMS.fogKill,
    surgeOn: DEFAULT_PARAMS.importSurgeOn,
    seed,
    temperatureShiftC: DEFAULT_TEMPERATURE_SHIFT,
    rainMultiplier: DEFAULT_RAIN_MULTIPLIER,
  })
}

function clampShare(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback
}

function clampSeed(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(MAX_SEED, Math.max(0, Math.round(value)))
}

function clampRange(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
}

// Keeps every value inside its allowed range. A share that is not a number falls back to the
// starting position, a surge value that is not true or false falls back to on, and a seed that
// is not a number falls back to 1; a seed with decimals is rounded. A temperature shift or a
// rain multiplier that is not a number falls back to the real weather (0 and 1).
export function clampAdvanced(a: AdvancedSettings): AdvancedSettings {
  return {
    immatureRemoval: clampShare(a.immatureRemoval, DEFAULT_PARAMS.cleanKill),
    foggingStrength: clampShare(a.foggingStrength, DEFAULT_PARAMS.fogKill),
    surgeOn: typeof a.surgeOn === 'boolean' ? a.surgeOn : DEFAULT_PARAMS.importSurgeOn,
    seed: clampSeed(a.seed, 1),
    temperatureShiftC: clampRange(
      a.temperatureShiftC,
      MIN_TEMPERATURE_SHIFT,
      MAX_TEMPERATURE_SHIFT,
      DEFAULT_TEMPERATURE_SHIFT,
    ),
    rainMultiplier: clampRange(
      a.rainMultiplier,
      MIN_RAIN_MULTIPLIER,
      MAX_RAIN_MULTIPLIER,
      DEFAULT_RAIN_MULTIPLIER,
    ),
  }
}