import { NextRequest, NextResponse } from 'next/server'
import { getDatabase } from '@/lib/database/connection'

// Force dynamic rendering for this API route
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase()
    const searchParams = request.nextUrl.searchParams
    
    // Parse query parameters
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '20')
    const type = searchParams.get('type')?.split(',').filter(Boolean)
    const source = searchParams.get('source')?.split(',').filter(Boolean)
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const minDistance = searchParams.get('minDistance')
    const maxDistance = searchParams.get('maxDistance')
    const search = searchParams.get('search')
    const summaryOnly = searchParams.get('summaryOnly') === 'true'
    
    // Build WHERE clause
    const conditions: string[] = []
    const params: Array<string | number> = []
    
    if (type?.length) {
      conditions.push(`type IN (${type.map(() => '?').join(',')})`)
      params.push(...type)
    }
    
    if (source?.length) {
      conditions.push(`source IN (${source.map(() => '?').join(',')})`)
      params.push(...source)
    }
    
    if (startDate) {
      conditions.push('start_date >= ?')
      params.push(startDate)
    }
    
    if (endDate) {
      conditions.push('start_date <= ?')
      params.push(endDate)
    }
    
    if (minDistance) {
      conditions.push('distance >= ?')
      params.push(parseFloat(minDistance))
    }
    
    if (maxDistance) {
      conditions.push('distance <= ?')
      params.push(parseFloat(maxDistance))
    }
    
    if (search) {
      conditions.push('(name LIKE ? OR description LIKE ?)')
      params.push(`%${search}%`, `%${search}%`)
    }
    
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const offset = (page - 1) * limit
    const activityPage = `
      FROM activities
      ${whereClause}
      ORDER BY start_date DESC
      LIMIT ? OFFSET ?
    `

    // The gallery counts all recent records, including those without GPS.
    // Keep the page boundary identical and send each polyline only once.
    if (searchParams.get('view') === 'routes') {
      const routeQuery = `
        SELECT id, name, type, start_date, location_city, summary_polyline,
               distance, moving_time, total_elevation_gain, average_speed, average_heartrate
        ${activityPage}
      `
      const activities = summaryOnly ? [] : db.prepare(routeQuery).all(...params, limit, offset)
      return NextResponse.json({ activities })
    }
    
    const aggregateQuery = `
      SELECT
        COUNT(*) as total,
        COALESCE(SUM(distance), 0) as total_distance,
        COALESCE(SUM(moving_time), 0) as total_time,
        COALESCE(SUM(
          CASE WHEN start_latitude IS NOT NULL AND start_longitude IS NOT NULL THEN 1 ELSE 0 END
        ), 0) as with_gps
      FROM activities
      ${whereClause}
    `
    const aggregateResult = db.prepare(aggregateQuery).get(...params) as {
      total: number
      total_distance: number
      total_time: number
      with_gps: number
    }
    const total = aggregateResult.total
    
    // Calculate pagination
    const totalPages = Math.ceil(total / limit)
    
    // Get activities
    const activitiesQuery = `
      SELECT 
        id, external_id, name, description, type, sport_type,
        start_date, start_date_local, timezone,
        distance, moving_time, elapsed_time, total_elevation_gain,
        average_speed, max_speed,
        average_heartrate, max_heartrate,
        start_latitude, start_longitude, end_latitude, end_longitude,
        location_city, location_state, location_country,
        summary_polyline, map_id,
        calories, average_cadence, average_power, weighted_average_power,
        source, created_at, updated_at, synced_at
      ${activityPage}
    `
    
    const activities = summaryOnly ? [] : db.prepare(activitiesQuery).all(...params, limit, offset)
    
    // Map database fields to TypeScript interface
    const mappedActivities = activities.map((activity: any) => ({
      ...activity,
      externalId: activity.external_id,
      startDate: activity.start_date,
      startDateLocal: activity.start_date_local,
      sportType: activity.sport_type,
      movingTime: activity.moving_time,
      elapsedTime: activity.elapsed_time,
      totalElevationGain: activity.total_elevation_gain,
      averageSpeed: activity.average_speed,
      maxSpeed: activity.max_speed,
      averageHeartrate: activity.average_heartrate,
      maxHeartrate: activity.max_heartrate,
      startLatitude: activity.start_latitude,
      startLongitude: activity.start_longitude,
      endLatitude: activity.end_latitude,
      endLongitude: activity.end_longitude,
      locationCity: activity.location_city,
      locationState: activity.location_state,
      locationCountry: activity.location_country,
      summaryPolyline: activity.summary_polyline,
      mapId: activity.map_id,
      averageCadence: activity.average_cadence,
      averagePower: activity.average_power,
      weightedAveragePower: activity.weighted_average_power,
      createdAt: activity.created_at,
      updatedAt: activity.updated_at,
      syncedAt: activity.synced_at
    }))
    
    // Get activity type summary
    const typeSummaryQuery = `
      SELECT 
        type,
        COUNT(*) as count,
        SUM(distance) as total_distance,
        SUM(moving_time) as total_time
      FROM activities 
      ${whereClause}
      GROUP BY type 
      ORDER BY count DESC
    `
    const typeSummary = db.prepare(typeSummaryQuery).all(...params)
    
    return NextResponse.json({
      activities: mappedActivities,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
      summary: {
        totalActivities: total,
        totalDistance: aggregateResult.total_distance,
        totalTime: aggregateResult.total_time,
        withGps: aggregateResult.with_gps,
        typeDistribution: typeSummary,
      },
      filters: {
        type,
        source,
        startDate,
        endDate,
        minDistance,
        maxDistance,
        search,
      },
    })
  } catch (error) {
    console.error('Activities API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch activities' },
      { status: 500 }
    )
  }
}
