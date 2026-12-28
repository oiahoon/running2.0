import { NextRequest, NextResponse } from 'next/server'
import { getDatabase } from '@/lib/database/connection'
import { inferRouteEffort } from '@/lib/routes'

export const dynamic = 'force-dynamic'

const pageSize = 5

type YearSummary = {
  year: number
  activities: number
  distance: number
  duration: number
  elevation: number
  longest: number
  routes: number
}

type Entry = {
  id: number
  type: string
  name: string
  city: string | null
  date: string
  distance: number
  duration: number
  elevation: number
  speed: number | null
  heartRate: number | null
}

function readDashboard(year: number, filter: string, requestedPage: number) {
  const db = getDatabase()
  // Keep the same calendar and units as /api/stats. The ledger only contains
  // routes, whereas the annual totals include indoor and non-GPS activities.
  const summaries = db.prepare(`
    SELECT CAST(strftime('%Y', start_date) AS INTEGER) AS year,
           COUNT(*) AS activities, COALESCE(SUM(distance), 0) AS distance, COALESCE(SUM(moving_time), 0) AS duration,
           COALESCE(SUM(total_elevation_gain), 0) AS elevation, COALESCE(MAX(distance), 0) AS longest,
           COUNT(NULLIF(summary_polyline, '')) AS routes
    FROM activities
    GROUP BY year HAVING year IS NOT NULL ORDER BY year DESC
  `).all() as YearSummary[]
  const summary = summaries.find((row) => row.year === year) ?? {
    year, activities: 0, distance: 0, duration: 0, elevation: 0, longest: 0, routes: 0,
  }
  const entries = db.prepare(`
    SELECT id, type, name, location_city AS city, COALESCE(NULLIF(start_date_local, ''), start_date) AS date,
           COALESCE(distance, 0) AS distance, COALESCE(moving_time, 0) AS duration,
           COALESCE(total_elevation_gain, 0) AS elevation,
           average_speed AS speed, average_heartrate AS heartRate
    FROM activities
    WHERE strftime('%Y', start_date) = ? AND summary_polyline <> ''
    ORDER BY start_date DESC, id DESC
  `).all(String(year)) as Entry[]
  const matches = entries.map((entry) => ({
    ...entry,
    effort: inferRouteEffort({
      type: entry.type,
      distanceMeters: entry.distance,
      movingTimeSeconds: entry.duration,
      elevationGainMeters: entry.elevation,
      averageSpeedMetersPerSecond: entry.speed ?? undefined,
      averageHeartRate: entry.heartRate ?? undefined,
    }),
  })).filter(({ effort }, index) => {
    if (filter === 'all') return true
    if (filter === 'new') return index < 8
    if (filter === 'tempo') return ['steady', 'tempo', 'hard'].includes(effort)
    return effort === filter
  })
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const page = Math.min(requestedPage, pages)
  const offset = (page - 1) * pageSize
  // Resolve geometry only for the visible rows, after effort filtering.
  const visible = matches.slice(offset, offset + pageSize)
  const paths = db.prepare(`SELECT id, summary_polyline FROM activities WHERE id IN (${visible.map(() => '?').join(',')})`)
    .all(...visible.map((entry) => entry.id)) as { id: number; summary_polyline: string }[]
  const geometry = new Map(paths.map((row) => [row.id, row.summary_polyline]))
  return {
    years: summaries.map((row) => row.year),
    summary, page, pages, offset, total: matches.length,
    routes: visible.map((entry) => ({ ...entry, polyline: geometry.get(entry.id) })),
  }
}

export type DashboardData = ReturnType<typeof readDashboard>
export type DashboardRoute = DashboardData['routes'][number]

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const year = Number(params.get('year') ?? new Date().getFullYear())
  const filter = params.get('filter') ?? 'all'
  const page = Number(params.get('page') ?? 1)
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || !Number.isSafeInteger(page) || page < 1 ||
      !['all', 'easy', 'tempo', 'long', 'new'].includes(filter)) {
    return NextResponse.json({ error: 'Invalid dashboard filter' }, { status: 400 })
  }
  try {
    return NextResponse.json(readDashboard(year, filter, page))
  } catch (error) {
    console.error('Dashboard query failed:', error)
    return NextResponse.json({ error: 'Dashboard unavailable' }, { status: 500 })
  }
}
