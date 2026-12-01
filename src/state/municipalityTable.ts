// The numbers for the results table of all municipalities (7.1): one row per municipality with the
// infections of the do-nothing run and of the policy run side by side, sorted from the most infections
// with "do nothing" to the fewest. It only joins and sorts what municipalityDetails already gives for
// each run, so the numbers are the same as on the maps. Plain functions: no fetching, no drawing, no React.

import { percentReduction } from './curve'
import type { MunicipalityDetails } from './municipalities'

export interface MunicipalityRow {
  name: string
  // people in the simulation (the real population is about 10 times larger)
  people: number
  // bite infections over the whole run, and per 1,000 simulated people, with "do nothing"
  baselineInfections: number
  baselinePerThousand: number
  // the same with your policy
  policyInfections: number
  policyPerThousand: number
  // (do nothing - policy) / do nothing, in percent: positive when the policy gives fewer infections,
  // negative when it gives more; null when "do nothing" has no infections
  percentReduction: number | null
}

// `baseline` and `policy` are the details of the two runs (municipalityDetails of each run's bite totals),
// in the same order. Throws when the lists have different lengths or a different municipality at the same
// position. The lists that are given are not changed.
export function municipalityTable(
  baseline: readonly MunicipalityDetails[],
  policy: readonly MunicipalityDetails[],
): MunicipalityRow[] {
  if (baseline.length !== policy.length) {
    throw new Error(
      `got ${baseline.length} municipalities for the do-nothing run but ${policy.length} for the policy run`,
    )
  }
  const rows = baseline.map((b, i): MunicipalityRow => {
    const p = policy[i]
    if (b.name !== p.name) {
      throw new Error(
        `municipality ${i + 1} is ${b.name} in the do-nothing run but ${p.name} in the policy run`,
      )
    }
    return {
      name: b.name,
      people: b.people,
      baselineInfections: b.infections,
      baselinePerThousand: b.perThousand,
      policyInfections: p.infections,
      policyPerThousand: p.perThousand,
      percentReduction: percentReduction(b.infections, p.infections),
    }
  })
  // most infections with "do nothing" first; the sort keeps the order of ties
  return rows.sort((a, b) => b.baselineInfections - a.baselineInfections)
}