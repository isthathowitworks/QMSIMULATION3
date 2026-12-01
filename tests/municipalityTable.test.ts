import { describe, expect, it } from 'vitest'
import type { MunicipalityDetails } from '../src/state/municipalities'
import { municipalityDetails } from '../src/state/municipalities'
import { municipalityTable } from '../src/state/municipalityTable'

function details(name: string, people: number, infections: number): MunicipalityDetails {
  return { name, people, infections, perThousand: people > 0 ? (infections / people) * 1000 : 0 }
}

describe('municipalityTable', () => {
  it('gives one row with the numbers of both runs side by side', () => {
    const rows = municipalityTable([details('A', 200, 20)], [details('A', 200, 5)])
    expect(rows).toHaveLength(1)
    expect(rows[0].name).toBe('A')
    expect(rows[0].people).toBe(200)
    expect(rows[0].baselineInfections).toBe(20)
    expect(rows[0].baselinePerThousand).toBeCloseTo(100, 10) // 20 / 200 * 1000
    expect(rows[0].policyInfections).toBe(5)
    expect(rows[0].policyPerThousand).toBeCloseTo(25, 10) // 5 / 200 * 1000
  })

  it('sorts by the do-nothing infections, the most first', () => {
    const baseline = [details('A', 100, 3), details('B', 100, 9), details('C', 100, 6)]
    const policy = [details('A', 100, 1), details('B', 100, 2), details('C', 100, 4)]
    const rows = municipalityTable(baseline, policy)
    expect(rows.map((r) => r.name)).toEqual(['B', 'C', 'A'])
    // each row keeps its own policy numbers after the sort
    expect(rows.map((r) => r.policyInfections)).toEqual([2, 4, 1])
  })

  it('sorts by the raw count and not by the rate per 1,000', () => {
    // A has more infections but a lower rate than B
    const baseline = [details('A', 1000, 10), details('B', 10, 5)]
    const policy = [details('A', 1000, 10), details('B', 10, 5)]
    expect(municipalityTable(baseline, policy).map((r) => r.name)).toEqual(['A', 'B'])
  })

  it('keeps the original order for municipalities with the same do-nothing infections', () => {
    const baseline = [details('A', 100, 5), details('B', 100, 9), details('C', 100, 5)]
    const policy = [details('A', 100, 0), details('B', 100, 0), details('C', 100, 0)]
    expect(municipalityTable(baseline, policy).map((r) => r.name)).toEqual(['B', 'A', 'C'])
  })

  it('gives the percent reduction of each row', () => {
    const baseline = [details('A', 100, 20)]
    const policy = [details('A', 100, 5)]
    expect(municipalityTable(baseline, policy)[0].percentReduction).toBeCloseTo(75, 10) // (20 - 5) / 20
  })

  it('gives a negative percent reduction when the policy is worse', () => {
    const rows = municipalityTable([details('A', 100, 10)], [details('A', 100, 15)])
    expect(rows[0].percentReduction).toBeCloseTo(-50, 10)
  })

  it('gives null for the percent reduction when do nothing has no infections', () => {
    const rows = municipalityTable([details('A', 100, 0)], [details('A', 100, 0)])
    expect(rows[0].percentReduction).toBeNull()
  })

  it('gives no rows for empty lists', () => {
    expect(municipalityTable([], [])).toEqual([])
  })

  it('does not change the lists it is given', () => {
    const baseline = [details('A', 100, 3), details('B', 100, 9)]
    const policy = [details('A', 100, 1), details('B', 100, 2)]
    municipalityTable(baseline, policy)
    expect(baseline.map((d) => d.name)).toEqual(['A', 'B'])
    expect(policy.map((d) => d.name)).toEqual(['A', 'B'])
  })

  it('throws when the lists have different lengths', () => {
    expect(() => municipalityTable([details('A', 100, 1), details('B', 100, 1)], [details('A', 100, 1)])).toThrow(
      '2 municipalities for the do-nothing run but 1 for the policy run',
    )
  })

  it('throws when a municipality is not the same in both lists', () => {
    expect(() => municipalityTable([details('A', 100, 1)], [details('B', 100, 1)])).toThrow(
      'municipality 1 is A in the do-nothing run but B in the policy run',
    )
  })

  it('works with the lists that municipalityDetails gives for the two runs', () => {
    const population = {
      barangays: [
        { municipality: 'A', simPeople: 100, households: 20 },
        { municipality: 'B', simPeople: 50, households: 10 },
        { municipality: 'A', simPeople: 100, households: 20 },
      ],
    }
    // A has 200 simulated people, B has 50
    const rows = municipalityTable(municipalityDetails(population, [4, 10]), municipalityDetails(population, [2, 1]))
    expect(rows.map((r) => r.name)).toEqual(['B', 'A']) // 10 infections with do nothing before 4
    expect(rows[0].people).toBe(50)
    expect(rows[0].baselinePerThousand).toBeCloseTo(200, 10) // 10 / 50 * 1000
    expect(rows[0].policyPerThousand).toBeCloseTo(20, 10) // 1 / 50 * 1000
    expect(rows[0].percentReduction).toBeCloseTo(90, 10) // (10 - 1) / 10
    expect(rows[1].percentReduction).toBeCloseTo(50, 10) // (4 - 2) / 4
  })
})