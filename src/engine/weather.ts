// Turns the weather file (public/data/weather.json) into the arrays the engine reads.
// rain14 is the rain over the last 14 days for every day of the record.

import { rolling14 } from './breeding'

// Shape of public/data/weather.json (rh is in the file but the model does not use it).
export interface WeatherFile {
  start: string
  days: number
  t2m: number[]
  rain: number[]
  rh?: number[]
}

export interface Weather {
  start: string
  days: number
  t2m: Float64Array
  rain: Float64Array
  rain14: Float64Array
}

export function buildWeather(file: WeatherFile): Weather {
  if (file.t2m.length !== file.days || file.rain.length !== file.days) {
    throw new Error(
      `weather file says ${file.days} days but has ${file.t2m.length} temperatures and ${file.rain.length} rain values`,
    )
  }
  const t2m = Float64Array.from(file.t2m)
  const rain = Float64Array.from(file.rain)
  return { start: file.start, days: file.days, t2m, rain, rain14: rolling14(rain) }
}

// A what-if weather (7.4a): the real record with every day's temperature moved by
// `temperatureShiftC` degrees and every day's rain multiplied by `rainMultiplier`.
// The yearly wet and dry seasons stay, because the shift is laid over the real days.
// The 14-day rain sums are worked out again from the new rain.
// With no shift (0 and 1) the weather that was given in comes back as it is.
// The weather that is given in is never changed: the worker keeps it for every run.
export function shiftWeather(
  weather: Weather,
  temperatureShiftC: number = 0,
  rainMultiplier: number = 1,
): Weather {
  const hotter = temperatureShiftC !== 0
  const rainier = rainMultiplier !== 1
  if (!hotter && !rainier) return weather
  const t2m = hotter ? weather.t2m.map((v) => v + temperatureShiftC) : weather.t2m
  const rain = rainier ? weather.rain.map((v) => v * rainMultiplier) : weather.rain
  const rain14 = rainier ? rolling14(rain) : weather.rain14
  return { start: weather.start, days: weather.days, t2m, rain, rain14 }
}