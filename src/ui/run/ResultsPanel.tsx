// What the page shows after a run: the headline number (how much lower the infections
// are than with "do nothing"), the infection curve, the two maps of bite infections per municipality
// (with a details box for the municipality that is hovered, focused or tapped), the results table of
// all municipalities under them, the household dots with the week slider (their outlines show the
// households of a municipality in the same way), the adult and immature mosquitoes per person, and the
// note about how to read the size of the reduction.
// It shows nothing until there is a comparison. If the map files are still loading or could not be
// loaded, only the map spot shows a short note: the headline number and the charts are not affected.
// The results table uses the same population file as the maps, so it shows under them or not at all.
// The household dots need the same files, so they show nothing while the files load or if they fail.

import { useEffect, useMemo, useState } from 'react'
import type { Comparison } from '../../state/curve'
import { mapColumns } from '../../state/mapData'
import type { MapFiles } from '../../state/mapData'
import { municipalityDetails } from '../../state/municipalities'
import { municipalityTable } from '../../state/municipalityTable'
import type { MapDataState } from '../../state/useMapData'
import { dotPositions } from '../map/dotPositions'
import HouseholdDots from '../map/HouseholdDots'
import { householdMunicipalities } from '../map/householdPositions'
import MapPair from '../map/MapPair'
import WeekSlider from '../map/WeekSlider'
import { clampWeek, pressPlayPause, tick } from '../map/weekPlayback'
import type { Playback } from '../map/weekPlayback'
import HeadlineNumber from './HeadlineNumber'
import InfectionChart from './InfectionChart'
import MosquitoChart from './MosquitoChart'
import MunicipalityResultsTable from './MunicipalityResultsTable'
import ResultsNote from './ResultsNote'

interface Props {
  comparison: Comparison | null
  mapState: MapDataState
}

// The same box as the maps (400 x 360); the dots must use the same numbers as dotPositions
const DOTS_WIDTH = 400
const DOTS_HEIGHT = 360

// Play moves one week every 100 ms (the speed stays fixed)
const PLAY_MS = 100

function MapArea({ comparison, mapState }: { comparison: Comparison; mapState: MapDataState }) {
  if (mapState.status === 'loading') return <p className="chart-note">Loading the map.</p>
  if (mapState.status === 'failed') {
    return (
      <p className="chart-note">
        The map could not be loaded ({mapState.message}). The numbers and charts are not affected.
      </p>
    )
  }
  const { map, population } = mapState.files
  const columns = mapColumns(comparison, population)
  if (columns === null) {
    return <p className="chart-note">The map does not match the number of municipalities in this run, so it is not shown.</p>
  }
  // mapColumns has checked that the run and the population file have the same number of municipalities,
  // so municipalityDetails cannot throw here, and both lists have the same municipalities in the same order
  const baselineDetails = municipalityDetails(population, comparison.baselineBitesByMunicipality)
  const policyDetails = municipalityDetails(population, comparison.policyBitesByMunicipality)
  return (
    <>
      <MapPair map={map} columns={columns} baselineDetails={baselineDetails} policyDetails={policyDetails} />
      <MunicipalityResultsTable rows={municipalityTable(baselineDetails, policyDetails)} />
    </>
  )
}

function HouseholdView({ comparison, files }: { comparison: Comparison; files: MapFiles }) {
  const { householdCount, baselineHouseholdStates, policyHouseholdStates } = comparison
  const [playback, setPlayback] = useState<Playback>({ week: 0, playing: false })

  // worked out once for these files, so the dots never move
  const positions = useMemo(
    () => dotPositions(files, householdCount, DOTS_WIDTH, DOTS_HEIGHT),
    [files, householdCount],
  )

  // which municipality each household is in, and the municipality names, for the details of the outlines;
  // HouseholdDots checks that the list fits the households and shows no details if it does not
  const municipalities = useMemo(() => householdMunicipalities(files.population.barangays), [files])

  // one row of household states per week
  const weeks = householdCount > 0 ? Math.floor(baselineHouseholdStates.length / householdCount) : 0

  useEffect(() => {
    if (!playback.playing) return undefined
    const timer = setInterval(() => {
      setPlayback((current) => tick(current.week, weeks))
    }, PLAY_MS)
    return () => clearInterval(timer)
  }, [playback.playing, weeks])

  if (positions === null) {
    return <p className="chart-note">The household dots do not match this run, so they are not shown.</p>
  }

  const week = clampWeek(playback.week, weeks)

  return (
    <>
      <HouseholdDots
        map={files.map}
        positions={positions}
        householdCount={householdCount}
        baselineStates={baselineHouseholdStates}
        policyStates={policyHouseholdStates}
        snapshot={week}
        width={DOTS_WIDTH}
        height={DOTS_HEIGHT}
        municipalityOf={municipalities.of}
        names={municipalities.names}
      />
      <WeekSlider
        week={week}
        weeks={weeks}
        playing={playback.playing}
        onWeekChange={(next) => setPlayback({ week: clampWeek(next, weeks), playing: false })}
        onPlayPause={() => setPlayback((current) => pressPlayPause(current.week, weeks, current.playing))}
      />
    </>
  )
}

function HouseholdArea({ comparison, mapState }: { comparison: Comparison; mapState: MapDataState }) {
  // while the files load or if they fail, the map spot already says so
  if (mapState.status !== 'ready') return null
  return <HouseholdView comparison={comparison} files={mapState.files} />
}

export default function ResultsPanel({ comparison, mapState }: Props) {
  if (comparison === null) return null

  return (
    <section className="results" aria-label="Results">
      <HeadlineNumber percentReduction={comparison.percentReduction} />
      <InfectionChart baselineWeekly={comparison.baselineWeekly} policyWeekly={comparison.policyWeekly} />
      <MapArea comparison={comparison} mapState={mapState} />
      <HouseholdArea comparison={comparison} mapState={mapState} />
      <MosquitoChart
        kind="adults"
        baselineWeekly={comparison.baselineAdultsPerPerson}
        policyWeekly={comparison.policyAdultsPerPerson}
      />
      <MosquitoChart
        kind="immatures"
        baselineWeekly={comparison.baselineImmaturesPerPerson}
        policyWeekly={comparison.policyImmaturesPerPerson}
      />
      <ResultsNote kind="afterRun" />
    </section>
  )
}