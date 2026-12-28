import type { getDatabase } from '@/lib/database/connection'
import { inferRouteEffort } from '@/lib/routes'

type Sample = {
  id: number
  name: string | null
  type: string
  day: string
  distance: number | null
  moving_time: number | null
  average_speed: number | null
  total_elevation_gain: number | null
  average_heartrate: number | null
}

export function getTrainingYears(db: ReturnType<typeof getDatabase>) {
  const rows = db.prepare(`
    SELECT DISTINCT CAST(strftime('%Y', start_date) AS INTEGER) AS year
    FROM activities
    WHERE year BETWEEN 1000 AND 9999
    ORDER BY year DESC
  `).all() as { year: number }[]
  return rows.map(({ year }) => year)
}

// Share the aggregate query's date and activity filters. Only the four most
// recent GPS samples need geometry, even for years with thousands of entries.
export function getTrainingSeries(db: ReturnType<typeof getDatabase>, whereClause: string, params: string[]) {
  const rows = db.prepare(`
    SELECT id, name, type, DATE(start_date) AS day, distance,
           moving_time, average_speed, total_elevation_gain, average_heartrate
    FROM activities ${whereClause}
    ORDER BY start_date DESC, id DESC
  `).all(...params) as Sample[]
  const samples = db.prepare(`
    SELECT id, summary_polyline FROM activities ${whereClause}
    AND summary_polyline <> ''
    ORDER BY start_date DESC, id DESC
    LIMIT 4
  `).all(...params) as { id: number; summary_polyline: string }[]
  const routes = new Map(samples.map((item) => [item.id, item.summary_polyline]))
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    day: row.day,
    distanceKm: (row.distance ?? 0) / 1000,
    effort: inferRouteEffort({
      type: row.type,
      distanceMeters: row.distance ?? undefined,
      movingTimeSeconds: row.moving_time ?? undefined,
      averageSpeedMetersPerSecond: row.average_speed ?? undefined,
      elevationGainMeters: row.total_elevation_gain ?? undefined,
      averageHeartRate: row.average_heartrate ?? undefined,
    }),
    polyline: routes.get(row.id),
  }))
}

export type TrainingPoint = ReturnType<typeof getTrainingSeries>[number]
