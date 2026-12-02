// The main controls of the app as one plain object, plus the cleaning presets.
// No React in here, so it can be tested on its own.

// The policy of one municipality (7.2b).
export interface MunicipalityPolicy {
  cleaningInterval: number // days between cleanings, 0 to 30; 0 = no cleaning
  compliance: number // share of due households that really clean, 0 to 1
  foggingTrigger: number // reported cases in 7 days needed to fog, 1 to 20
}

export interface PolicyControls {
  cleaningInterval: number // days between cleanings, 1 to 30; 0 = no cleaning
  compliance: number // share of due households that really clean, 0 to 1
  foggingOn: boolean
  foggingTrigger: number // reported cases in 7 days needed to fog, 1 to 20
  runs: number // number of runs to average, 1 to MAX_RUNS
  // Per municipality (7.2b): one entry for each municipality, in world order (World.municipalities).
  // Leave it out for "one value for all": the interval, compliance and trigger above are used
  // everywhere. With it, each entry wins over those three values. Fogging on or off stays one
  // switch for the whole province.
  perMunicipality?: MunicipalityPolicy[]
}

export const MAX_RUNS = 10

// starting position of the controls (the real policy: waste collection every 7 days,
// fogging at 1 case; compliance 50% is the top of the PHO's 26-50% estimate)
export const DEFAULT_CONTROLS: PolicyControls = {
  cleaningInterval: 7,
  compliance: 0.5,
  foggingOn: true,
  foggingTrigger: 1,
  runs: 1,
}

export interface CleaningPreset {
  id: string
  label: string
  cleaningInterval: number
  compliance: number
}

export const CLEANING_PRESETS: CleaningPreset[] = [
  { id: 'none', label: 'No cleaning', cleaningInterval: 0, compliance: 0 },
  { id: 'weekly-low', label: 'Weekly, low compliance', cleaningInterval: 7, compliance: 0.26 },
  { id: 'weekly-moderate', label: 'Weekly, moderate compliance', cleaningInterval: 7, compliance: 0.5 },
  { id: 'weekly-high', label: 'Weekly, high compliance', cleaningInterval: 7, compliance: 0.75 },
  { id: 'frequent', label: 'Frequent', cleaningInterval: 3, compliance: 0.5 },
  { id: 'infrequent', label: 'Infrequent', cleaningInterval: 14, compliance: 0.5 },
]

// A preset sets only cleaning interval and compliance; fogging and runs stay as they are.
export function applyPreset(controls: PolicyControls, preset: CleaningPreset): PolicyControls {
  return {
    ...controls,
    cleaningInterval: preset.cleaningInterval,
    compliance: preset.compliance,
  }
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

function clampShare(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback
}

// Keeps every control inside its allowed range (a bad value falls back to the starting position).
// A bad value in a municipality's entry falls back to the main control's value.
export function clampControls(c: PolicyControls): PolicyControls {
  const clamped: PolicyControls = {
    cleaningInterval: clampInt(c.cleaningInterval, 0, 30, DEFAULT_CONTROLS.cleaningInterval),
    compliance: clampShare(c.compliance, DEFAULT_CONTROLS.compliance),
    foggingOn: c.foggingOn === true,
    foggingTrigger: clampInt(c.foggingTrigger, 1, 20, DEFAULT_CONTROLS.foggingTrigger),
    runs: clampInt(c.runs, 1, MAX_RUNS, DEFAULT_CONTROLS.runs),
  }
  // not a list, or an empty one, means "one value for all"
  if (Array.isArray(c.perMunicipality) && c.perMunicipality.length > 0) {
    clamped.perMunicipality = c.perMunicipality.map((row) => ({
      cleaningInterval: clampInt(row?.cleaningInterval, 0, 30, clamped.cleaningInterval),
      compliance: clampShare(row?.compliance, clamped.compliance),
      foggingTrigger: clampInt(row?.foggingTrigger, 1, 20, clamped.foggingTrigger),
    }))
  }
  return clamped
}

// Back to "one value for all": the per-municipality entries are dropped (the reset).
export function withoutOverrides(controls: PolicyControls): PolicyControls {
  const copy: PolicyControls = { ...controls }
  delete copy.perMunicipality
  return copy
}

// Gives every municipality the main interval, compliance and trigger as its own entry
// (the starting point of the "per municipality" table, and "same value for all" again).
// `municipalityCount` is the number of municipalities in the world; anything that is not a
// whole number of 1 or more gives "one value for all".
export function withSameValueForAll(controls: PolicyControls, municipalityCount: number): PolicyControls {
  if (!Number.isInteger(municipalityCount) || municipalityCount < 1) return withoutOverrides(controls)
  return {
    ...controls,
    perMunicipality: Array.from({ length: municipalityCount }, () => ({
      cleaningInterval: controls.cleaningInterval,
      compliance: controls.compliance,
      foggingTrigger: controls.foggingTrigger,
    })),
  }
}

// Changes one municipality's entry (7.2c) and keeps every other entry; with no entries yet, the
// others start from the main values. `municipalityCount` is the number of municipalities in the
// world. A count or an index that is not a whole number in range changes nothing. The result is
// clamped, so a value that is out of range or not a number is fixed here.
export function setMunicipality(
  controls: PolicyControls,
  index: number,
  change: Partial<MunicipalityPolicy>,
  municipalityCount: number,
): PolicyControls {
  if (!Number.isInteger(municipalityCount) || municipalityCount < 1) return controls
  if (!Number.isInteger(index) || index < 0 || index >= municipalityCount) return controls
  const rows: MunicipalityPolicy[] = Array.from({ length: municipalityCount }, (_, i) => {
    const own = controls.perMunicipality?.[i]
    return {
      cleaningInterval: own?.cleaningInterval ?? controls.cleaningInterval,
      compliance: own?.compliance ?? controls.compliance,
      foggingTrigger: own?.foggingTrigger ?? controls.foggingTrigger,
    }
  })
  rows[index] = { ...rows[index], ...change }
  return clampControls({ ...controls, perMunicipality: rows })
}

// The preset the controls currently match, or null if none does.
export function matchingPreset(controls: PolicyControls): CleaningPreset | null {
  return (
    CLEANING_PRESETS.find(
      (p) => p.cleaningInterval === controls.cleaningInterval && p.compliance === controls.compliance,
    ) ?? null
  )
}