// The results table of all municipalities (7.1): one row per municipality with the bite infections of
// the "do nothing" run and of your policy side by side, and how much lower or higher the policy is.
// It only draws the rows it is given (already sorted by municipalityTable). Four columns with two-line
// cells, so it fits a phone without sideways scrolling. Its CSS is in MunicipalityResultsTable.css.

import './MunicipalityResultsTable.css'
import type { MunicipalityRow } from '../../state/municipalityTable'

interface Props {
  rows: MunicipalityRow[]
}

// A whole number with thousands separators, for example 18,986.
function countLabel(value: number): string {
  return Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : '0'
}

// At most three significant digits and no floating point noise, same as the details box.
function rateLabel(value: number): string {
  return Number.isFinite(value) && value > 0 ? String(Number(value.toPrecision(3))) : '0'
}

// Whole percents, like the headline number: 99.6 shows as 99%, and only exactly 100 shows as 100%.
// A change that rounds to 0 is "No change".
function changeLabel(percent: number | null): string {
  if (percent === null || !Number.isFinite(percent)) return 'n/a'
  const size = Math.abs(percent)
  let whole = Math.round(size)
  if (whole === 100 && size < 100) whole = 99
  if (whole === 0) return 'No change'
  return percent > 0 ? `${whole}% fewer` : `${whole}% more`
}

export default function MunicipalityResultsTable({ rows }: Props) {
  return (
    <section className="municipality-table" aria-label="Results per municipality">
      <h3 className="municipality-table-title">Results per municipality</h3>
      {rows.length === 0 ? (
        <p className="chart-note">There are no municipalities to show.</p>
      ) : (
        <>
          <p className="municipality-table-intro">
            Bite infections over the whole run, with the number per 1,000 people under each. Sorted by the
            infections with do nothing, the most first.
          </p>
          <table className="municipality-table-grid">
            <thead>
              <tr>
                <th scope="col">Municipality</th>
                <th scope="col">Do nothing</th>
                <th scope="col">Your policy</th>
                <th scope="col">Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name}>
                  <th scope="row">
                    <span className="municipality-table-main">{row.name}</span>
                    <span className="municipality-table-sub">{`${countLabel(row.people)} people`}</span>
                  </th>
                  <td>
                    <span className="municipality-table-main">{countLabel(row.baselineInfections)}</span>
                    <span className="municipality-table-sub">{`${rateLabel(row.baselinePerThousand)} per 1,000`}</span>
                  </td>
                  <td>
                    <span className="municipality-table-main">{countLabel(row.policyInfections)}</span>
                    <span className="municipality-table-sub">{`${rateLabel(row.policyPerThousand)} per 1,000`}</span>
                  </td>
                  <td>
                    <span className="municipality-table-main">{changeLabel(row.percentReduction)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="municipality-table-note">
            These are counts of simulated people in the model, not real case numbers. The real population is
            about 10 times larger.
          </p>
        </>
      )}
    </section>
  )
}