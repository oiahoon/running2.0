'use client'

import { useState, useEffect, useMemo } from 'react'
import { shouldShowOnMap, shouldShowTrack, getActivityConfig } from '@/lib/config/activities'
import { checkStaticMapExists } from '@/lib/utils/cdn'
import ActivitySelector from '@/components/ActivitySelector'
import { AtlasIcon } from '@/components/icons/AtlasIcon'
import { RouteGlyph } from '@/components/routes/RouteGlyph'
import { activityLabel, useI18n } from '@/lib/i18n'

interface Activity {
  id: number
  external_id?: string | number
  externalId?: string | number
  name: string
  type: string
  distance: number
  start_latitude?: number
  start_longitude?: number
  startLatitude?: number
  startLongitude?: number
  end_latitude?: number
  end_longitude?: number
  endLatitude?: number
  endLongitude?: number
  summary_polyline?: string
  summaryPolyline?: string
  start_date: string
  startDate?: string
  location_city?: string
  location_state?: string
  location_country?: string
  locationCity?: string
  locationState?: string
  locationCountry?: string
}

interface RunningMapProps {
  activities: Activity[]
  height?: number
  showControls?: boolean
  defaultView?: 'overview' | 'single'
  showActivityInfo?: boolean // New prop to control activity info display
}

// Simple polyline decoder for basic route display
function decodePolyline(encoded: string): [number, number][] {
  if (!encoded) return []
  
  try {
    const poly = []
    let index = 0
    let lat = 0
    let lng = 0

    while (index < encoded.length) {
      let b, shift = 0, result = 0
      do {
        b = encoded.charCodeAt(index++) - 63
        result |= (b & 0x1f) << shift
        shift += 5
      } while (b >= 0x20)
      const dlat = ((result & 1) !== 0 ? ~(result >> 1) : (result >> 1))
      lat += dlat

      shift = 0
      result = 0
      do {
        b = encoded.charCodeAt(index++) - 63
        result |= (b & 0x1f) << shift
        shift += 5
      } while (b >= 0x20)
      const dlng = ((result & 1) !== 0 ? ~(result >> 1) : (result >> 1))
      lng += dlng

      poly.push([lat / 1e5, lng / 1e5] as [number, number])
    }
    return poly
  } catch (error) {
    console.warn('Failed to decode polyline:', error)
    return []
  }
}

// Image preload cache to prevent unnecessary reloading
const imagePreloadCache = new Map<string, {
  loaded: boolean
  loading: boolean
  error: boolean
  image: HTMLImageElement
  timestamp: number
}>()

// Cache duration: 10 minutes
const IMAGE_CACHE_DURATION = 10 * 60 * 1000

// Clean up old cache entries periodically
const cleanupImageCache = () => {
  const now = Date.now()
  for (const [url, entry] of imagePreloadCache.entries()) {
    if (now - entry.timestamp > IMAGE_CACHE_DURATION) {
      imagePreloadCache.delete(url)
    }
  }
}

function getActivityId(activity: Activity): string | number {
  return activity.external_id || activity.externalId || activity.id
}

function getStartLatitude(activity: Activity): number | undefined {
  return activity.start_latitude ?? activity.startLatitude
}

function getStartLongitude(activity: Activity): number | undefined {
  return activity.start_longitude ?? activity.startLongitude
}

function getEndLatitude(activity: Activity): number | undefined {
  return activity.end_latitude ?? activity.endLatitude
}

function getEndLongitude(activity: Activity): number | undefined {
  return activity.end_longitude ?? activity.endLongitude
}

function getSummaryPolyline(activity: Activity): string | undefined {
  return activity.summary_polyline ?? activity.summaryPolyline
}

function hasStartLocation(activity: Activity): boolean {
  return Boolean(getStartLatitude(activity) && getStartLongitude(activity))
}

// Preload adjacent activity maps for better UX
const preloadAdjacentMaps = async (activities: Activity[], currentIndex: number) => {
  cleanupImageCache()
  const preloadPromises: Promise<void>[] = []
  
  // Preload previous and next 2 activities
  for (let i = Math.max(0, currentIndex - 2); i <= Math.min(activities.length - 1, currentIndex + 2); i++) {
    if (i === currentIndex) continue // Skip current activity
    
    const activity = activities[i]
    if (!hasStartLocation(activity)) continue
    
    const activityId = getActivityId(activity)
    
    preloadPromises.push(
      checkStaticMapExists(activityId.toString())
        .then(mapCheck => {
          if (mapCheck.exists && !imagePreloadCache.has(mapCheck.url)) {
            // Preload in background
            const img = new Image()
            
            imagePreloadCache.set(mapCheck.url, {
              loaded: false,
              loading: true,
              error: false,
              image: img,
              timestamp: Date.now()
            })
            
            img.onload = () => {
              imagePreloadCache.set(mapCheck.url, {
                loaded: true,
                loading: false,
                error: false,
                image: img,
                timestamp: Date.now()
              })
            }
            
            img.onerror = () => {
              imagePreloadCache.set(mapCheck.url, {
                loaded: false,
                loading: false,
                error: true,
                image: img,
                timestamp: Date.now()
              })
            }
            
            img.src = mapCheck.url
          }
        })
        .catch(() => {
          // Ignore preload errors
        })
    )
  }
  
  // Don't wait for preloading to complete
  Promise.all(preloadPromises).catch(() => {
    // Ignore preload errors
  })
}

// Utility function to check if static map exists and create URL
async function getStaticMapUrl(activity: Activity, width: number, height: number): Promise<string | null> {
  // Use externalId for static map filename (Strava activity ID)
  const activityId = getActivityId(activity)
  
  try {
    // Check if static map exists (tries CDN first, then local)
    const mapCheck = await checkStaticMapExists(activityId.toString())
    
    if (mapCheck.exists) {
      return mapCheck.url
    }
  } catch (error) {
    // Static map doesn't exist, will fallback to API
    console.error(`Static map check failed for activity ${activityId}:`, error)
  }
  
  return null
}

// Utility function to create safe Mapbox URLs with caching
async function createCachedMapboxUrl(
  activities: Activity[], 
  bounds: { minLat: number, maxLat: number, minLng: number, maxLng: number },
  width: number,
  height: number,
  token: string
): Promise<string> {
  // For single activity, try static map first
  if (activities.length === 1) {
    const staticUrl = await getStaticMapUrl(activities[0], width, height)
    if (staticUrl) {
      return staticUrl
    }
  }
  
  // For single activity with polyline, try localStorage cache
  if (activities.length === 1 && getSummaryPolyline(activities[0])) {
    const activity = activities[0]
    const activityId = getActivityId(activity)
    
    // Check cache first (client-side, we'll use a simpler approach)
    const cacheKey = `map-${activityId}-${width}x${height}`
    const cachedUrl = localStorage.getItem(cacheKey)
    
    if (cachedUrl && !cachedUrl.startsWith('/maps/')) { // Don't cache static map paths
      // Check if cached URL is still valid (not older than 1 day)
      const cacheTime = localStorage.getItem(`${cacheKey}-time`)
      if (cacheTime && Date.now() - parseInt(cacheTime) < 24 * 60 * 60 * 1000) {
        return cachedUrl
      }
    }
    
    // Generate new URL
    const newUrl = createSafeMapboxUrl(activities, bounds, width, height, token)
    
    // Cache the URL (but don't cache static map paths)
    if (!newUrl.startsWith('/maps/')) {
      localStorage.setItem(cacheKey, newUrl)
      localStorage.setItem(`${cacheKey}-time`, Date.now().toString())
    }
    
    return newUrl
  }
  
  // For other cases, use regular URL generation
  return createSafeMapboxUrl(activities, bounds, width, height, token)
}

function createSafeMapboxUrl(
  activities: Activity[], 
  bounds: { minLat: number, maxLat: number, minLng: number, maxLng: number },
  width: number,
  height: number,
  token: string
): string {
  const centerLat = (bounds.minLat + bounds.maxLat) / 2
  const centerLng = (bounds.minLng + bounds.maxLng) / 2
  
  // Calculate zoom
  const latDiff = bounds.maxLat - bounds.minLat
  const lngDiff = bounds.maxLng - bounds.minLng
  const maxDiff = Math.max(latDiff, lngDiff)
  
  let zoom = 10
  if (maxDiff < 0.01) zoom = 14
  else if (maxDiff < 0.05) zoom = 12
  else if (maxDiff < 0.1) zoom = 11
  else if (maxDiff < 0.5) zoom = 9
  else if (maxDiff < 1) zoom = 8
  else zoom = 7

  const baseUrl = `https://api.mapbox.com/styles/v1/mapbox/dark-v11/static/`
  const suffix = `/${centerLng},${centerLat},${zoom},0/${width}x${height}@2x?access_token=${token}`
  
  // Strategy 1: Single activity with full route
  if (activities.length === 1 && getSummaryPolyline(activities[0])) {
    const activity = activities[0]
    const polyline = `path-4+ff0000-1.0(${encodeURIComponent(getSummaryPolyline(activity) || '')})`
    const startMarker = `pin-s-s+ff0000(${getStartLongitude(activity)},${getStartLatitude(activity)})`
    const endMarker = getEndLongitude(activity) && getEndLatitude(activity)
      ? `pin-s-f+00ff00(${getEndLongitude(activity)},${getEndLatitude(activity)})`
      : ''
    
    const overlays = [polyline, startMarker, endMarker].filter(Boolean).join(',')
    const url = `${baseUrl}${overlays}${suffix}`
    
    if (url.length < 2000) return url
  }
  
  // Strategy 2: Multiple activities - just show markers
  const markers = activities
    .filter(hasStartLocation)
    .slice(0, 10) // Limit markers
    .map(a => `pin-s+ff0000(${getStartLongitude(a)},${getStartLatitude(a)})`)
    .join(',')
  
  const markersUrl = `${baseUrl}${markers}${suffix}`
  if (markersUrl.length < 2000) return markersUrl
  
  // Strategy 3: Fallback to just center point
  const fallbackUrl = `${baseUrl}pin-l+ff0000(${centerLng},${centerLat})${suffix}`
  return fallbackUrl
}

// Calculate bounds for activities
function calculateBounds(activities: Activity[]): { 
  minLat: number, maxLat: number, minLng: number, maxLng: number 
} | null {
  const validActivities = activities.filter(a => 
    hasStartLocation(a)
  )
  
  if (validActivities.length === 0) return null

  let minLat = getStartLatitude(validActivities[0])!
  let maxLat = getStartLatitude(validActivities[0])!
  let minLng = getStartLongitude(validActivities[0])!
  let maxLng = getStartLongitude(validActivities[0])!

  validActivities.forEach(activity => {
    const startLat = getStartLatitude(activity)
    const startLng = getStartLongitude(activity)
    const endLat = getEndLatitude(activity)
    const endLng = getEndLongitude(activity)

    if (startLat && startLng) {
      minLat = Math.min(minLat, startLat)
      maxLat = Math.max(maxLat, startLat)
      minLng = Math.min(minLng, startLng)
      maxLng = Math.max(maxLng, startLng)
    }
    
    if (endLat && endLng) {
      minLat = Math.min(minLat, endLat)
      maxLat = Math.max(maxLat, endLat)
      minLng = Math.min(minLng, endLng)
      maxLng = Math.max(maxLng, endLng)
    }

    // Include polyline points in bounds calculation
    const summaryPolyline = getSummaryPolyline(activity)
    if (summaryPolyline) {
      const points = decodePolyline(summaryPolyline)
      points.forEach(([lat, lng]) => {
        minLat = Math.min(minLat, lat)
        maxLat = Math.max(maxLat, lat)
        minLng = Math.min(minLng, lng)
        maxLng = Math.max(maxLng, lng)
      })
    }
  })

  // Add padding
  const latPadding = (maxLat - minLat) * 0.1
  const lngPadding = (maxLng - minLng) * 0.1

  return {
    minLat: minLat - latPadding,
    maxLat: maxLat + latPadding,
    minLng: minLng - lngPadding,
    maxLng: maxLng + lngPadding
  }
}

// Format location with smart truncation and better display
function formatLocation(activity: Activity): { short: string; full: string } {
  const parts = [
    activity.location_city ?? activity.locationCity,
    activity.location_state ?? activity.locationState,
    activity.location_country ?? activity.locationCountry
  ].filter(Boolean)
  
  if (parts.length === 0) return { short: '', full: '' }
  
  const fullLocation = parts.join(', ')
  
  // Create short version
  let shortLocation = ''
  const city = activity.location_city ?? activity.locationCity
  const country = activity.location_country ?? activity.locationCountry
  if (city && country) {
    shortLocation = `${city}, ${country}`
  } else if (city) {
    shortLocation = city
  } else if (country) {
    shortLocation = country
  } else {
    shortLocation = parts[0] || ''
  }
  
  // If short version is still too long, truncate city name
  if (shortLocation.length > 25 && city) {
    const truncatedCity = city.length > 12 
      ? city.substring(0, 12) + '...'
      : city
    shortLocation = country
      ? `${truncatedCity}, ${country}`
      : truncatedCity
  }
  
  return { short: shortLocation, full: fullLocation }
}

function MapboxMap({ activities, height, selectedActivity }: {
  activities: Activity[]
  height: number
  selectedActivity: Activity | null
}) {
  const { t } = useI18n()
  const hasMapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  const [staticMapUrl, setStaticMapUrl] = useState<string>('')
  const [isLoadingMap, setIsLoadingMap] = useState(true)
  
  const displayActivities = useMemo(
    () => selectedActivity ? [selectedActivity] : activities.filter(hasStartLocation),
    [activities, selectedActivity]
  )

  const bounds = useMemo(() => calculateBounds(displayActivities), [displayActivities])

  // Handle staticMapUrl changes with caching
  useEffect(() => {
    if (!staticMapUrl) {
      // Synchronizes the image loader state with the currently selected static URL.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsLoadingMap(false)
      return
    }

    cleanupImageCache()
    let isCancelled = false
    let pollTimeoutId: ReturnType<typeof setTimeout> | undefined

    // Check if image is already cached
    const cached = imagePreloadCache.get(staticMapUrl)
    if (cached) {
      if (cached.loaded) {
        setIsLoadingMap(false)
        return
      } else if (cached.loading) {
        setIsLoadingMap(true)
        
        // Wait for existing load to complete
        const checkLoaded = () => {
          if (isCancelled) return
          const current = imagePreloadCache.get(staticMapUrl)
          if (current && (current.loaded || current.error)) {
            setIsLoadingMap(false)
          } else {
            pollTimeoutId = setTimeout(checkLoaded, 100)
          }
        }
        checkLoaded()
        return () => {
          isCancelled = true
          if (pollTimeoutId) clearTimeout(pollTimeoutId)
        }
      } else if (cached.error) {
        setIsLoadingMap(false)
        return
      }
    }

    const img = new Image()
    
    // Mark as loading in cache
    imagePreloadCache.set(staticMapUrl, {
      loaded: false,
      loading: true,
      error: false,
      image: img,
      timestamp: Date.now()
    })
    
    const handleLoad = () => {
      if (!isCancelled) {
        // Update cache
        imagePreloadCache.set(staticMapUrl, {
          loaded: true,
          loading: false,
          error: false,
          image: img,
          timestamp: Date.now()
        })
        
        setIsLoadingMap(false)
      }
    }
    
    const handleError = () => {
      if (!isCancelled) {
        console.error('Map image load failed:', staticMapUrl)
        
        // Update cache with error state
        imagePreloadCache.set(staticMapUrl, {
          loaded: false,
          loading: false,
          error: true,
          image: img,
          timestamp: Date.now()
        })
        
        setIsLoadingMap(false)
      }
    }
    
    img.onload = handleLoad
    img.onerror = handleError
    
    // Start loading
    setIsLoadingMap(true)
    img.src = staticMapUrl
    
    // Cleanup function
    return () => {
      isCancelled = true
      
      // Don't remove from cache, but clean up event listeners
      img.onload = null
      img.onerror = null
    }
  }, [staticMapUrl])

  // Generate map URL with debouncing
  useEffect(() => {
    if (!bounds || displayActivities.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsLoadingMap(false)
      return
    }

    let isCancelled = false
    
    // Add a small delay to debounce rapid changes
    const timeoutId = setTimeout(async () => {
      if (isCancelled) return
      
      try {
        const mapWidth = Math.min(600, height * 1.5)
        const url = hasMapboxToken
          ? await createCachedMapboxUrl(displayActivities, bounds, mapWidth, height, hasMapboxToken)
          : displayActivities.length === 1
            ? await getStaticMapUrl(displayActivities[0], mapWidth, height)
            : null
        
        if (!isCancelled) {
          setStaticMapUrl(url || '')
          if (!url) setIsLoadingMap(false)
        }
      } catch (error) {
        if (!isCancelled) {
          console.error('Error generating map URL:', error)
          setIsLoadingMap(false)
        }
      }
    }, 100) // 100ms debounce
    
    return () => {
      isCancelled = true
      clearTimeout(timeoutId)
    }
  }, [displayActivities, bounds, height, hasMapboxToken])

  if (!hasMapboxToken && !isLoadingMap && !staticMapUrl) {
    const previewActivity = displayActivities.length === 1 ? displayActivities[0] : null
    const previewPolyline = previewActivity?.summary_polyline || previewActivity?.summaryPolyline

    if (previewActivity && previewPolyline) {
      return (
        <div
          className="route-map-frame overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--route-canvas)]"
          style={{ height }}
        >
          <RouteGlyph
            encodedPolyline={previewPolyline}
            color={getActivityConfig(previewActivity.type).color}
            width={480}
            height={Math.max(height, 160)}
            padding={height <= 240 ? 24 : 36}
            maxPoints={height <= 240 ? 120 : 240}
            strokeWidth={height <= 240 ? 4 : 5}
            animate={false}
            label={`${activityLabel(previewActivity.name, t)} ${t('dashboard.routeShape')}`}
          />
        </div>
      )
    }

    if (height <= 240) {
      return (
        <div
          className="route-map-frame grid place-items-center rounded-lg border border-[var(--line)] bg-[var(--bg)] text-center"
          style={{ height }}
        >
          <div className="px-4">
            <AtlasIcon name="map" className="mx-auto mb-2 h-8 w-8 text-[var(--route-green)]" />
            <p className="text-sm text-[var(--text-muted)]">{t('map.noMap')}</p>
          </div>
        </div>
      )
    }

    return (
      <div 
        className="route-map-frame overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--route-canvas)]"
        style={{ height }}
      >
        <div className="h-full flex flex-col">
          <div className="bg-white dark:bg-gray-900 px-4 py-3 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                {t('map.activityRoutes')}
              </h3>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {t('map.activitiesCount', { count: displayActivities.length })}
              </span>
            </div>
          </div>
          
          <div className="flex-1 p-4">
            <div className="text-center mb-4">
              <AtlasIcon name="map" className="mx-auto mb-2 h-8 w-8 text-[var(--route-green)]" />
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                {t('map.tokenRequired')}
              </p>
            </div>
            
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {displayActivities.slice(0, 10).map((activity) => {
                const location = formatLocation(activity)
                const activityTypeKey = `activity.type.${activity.type}`
                const translatedActivityType = t(activityTypeKey)
                return (
                  <div key={activity.id} className="flex items-center justify-between p-3 bg-white dark:bg-gray-800 rounded-lg border hover:shadow-sm transition-shadow">
                    <div className="flex-1 min-w-0 pr-3">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                        {activity.name}
                      </p>
                      <div className="flex items-center space-x-2 text-xs text-gray-500 dark:text-gray-400 mt-1">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                          {translatedActivityType === activityTypeKey ? activity.type : translatedActivityType}
                        </span>
                        <span>{(activity.distance / 1000).toFixed(1)}km</span>
                      </div>
                      {location.short && (
                        <div className="flex items-center mt-1">
                          <span className="text-xs text-gray-400 dark:text-gray-500 truncate" title={location.full}>
                            <AtlasIcon name="pin" className="mr-1 inline h-3.5 w-3.5" /> {location.short}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-gray-400 dark:text-gray-500 text-right flex-shrink-0">
                      <div className="font-mono">{activity.start_latitude?.toFixed(3)}</div>
                      <div className="font-mono">{activity.start_longitude?.toFixed(3)}</div>
                    </div>
                  </div>
                )
              })}
            </div>
            
            <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-xs text-blue-800 dark:text-blue-200">
                <strong>{t('map.enableRoutes')}</strong><br/>
                {t('map.enableStep1')}<br/>
                {t('map.enableStep2')}
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!bounds) {
    return (
      <div 
        className="bg-gray-100 dark:bg-gray-800 rounded-lg flex items-center justify-center border-2 border-dashed border-gray-300 dark:border-gray-600"
        style={{ height }}
      >
        <div className="text-center p-8">
          <AtlasIcon name="pin" className="mx-auto mb-4 h-12 w-12 text-[var(--route-green)]" />
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            {t('map.noLocationData')}
          </h3>
          <p className="text-gray-500 dark:text-gray-400">
            {t('map.noLocationCopy')}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div 
      className="route-map-frame relative overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--route-canvas)]"
      style={{ height }}
    >
      {isLoadingMap ? (
        <div className="h-full flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      ) : staticMapUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img 
            src={staticMapUrl}
            alt={t('map.routeMap')}
            className="w-full h-full object-cover"
            onError={(e) => {
              console.error('Map display failed:', staticMapUrl)
              e.currentTarget.style.display = 'none'
              const fallback = e.currentTarget.nextElementSibling as HTMLElement
              if (fallback) fallback.classList.remove('hidden')
            }}
          />
        </>
      ) : (
        <div className="h-full flex items-center justify-center">
          <div className="text-center p-8">
            <AtlasIcon name="map" className="mx-auto mb-4 h-12 w-12 text-[var(--route-green)]" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
              {t('map.noMap')}
            </h3>
            <p className="text-gray-500 dark:text-gray-400">
              {t('map.noMapCopy')}
            </p>
          </div>
        </div>
      )}
      
      <div className="hidden h-full flex items-center justify-center">
        <div className="text-center p-8">
          <AtlasIcon name="warning" className="mx-auto mb-4 h-12 w-12 text-[var(--route-red)]" />
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            {t('map.loadingFailed')}
          </h3>
          <p className="text-gray-500 dark:text-gray-400 mb-2">
            {t('map.loadingFailedCopy')}
          </p>
          <p className="text-xs text-gray-400 dark:text-gray-500">
            {t('map.checkToken')}
          </p>
        </div>
      </div>
    </div>
  )
}

export default function RunningMap({ 
  activities = [], 
  height = 400, 
  showControls = true,
  defaultView = 'single',
  showActivityInfo = true // Default to true for backward compatibility
}: RunningMapProps) {
  const { t, dateLocale } = useI18n()
  const [selectedActivityId, setSelectedActivityId] = useState<number | null>(null)

  // Filter activities that should show on map (Run, Walk, Hike, Ride)
  const mapEnabledActivities = useMemo(
    () => activities.filter(activity => shouldShowOnMap(activity.type) && hasStartLocation(activity)),
    [activities]
  )

  const selectedActivity = useMemo(() => {
    if (selectedActivityId === null) return mapEnabledActivities[0] ?? null
    return mapEnabledActivities.find((activity) => activity.id === selectedActivityId) ?? mapEnabledActivities[0] ?? null
  }, [mapEnabledActivities, selectedActivityId])
  const selectedActivityTypeKey = selectedActivity ? `activity.type.${selectedActivity.type}` : ''
  const selectedActivityType = selectedActivity
    ? (t(selectedActivityTypeKey) === selectedActivityTypeKey ? selectedActivity.type : t(selectedActivityTypeKey))
    : ''

  // Preload adjacent maps when selected activity changes
  useEffect(() => {
    if (selectedActivity && mapEnabledActivities.length > 1) {
      const currentIndex = mapEnabledActivities.findIndex(a => a.id === selectedActivity.id)
      if (currentIndex >= 0) {
        // Preload adjacent activities in background
        preloadAdjacentMaps(mapEnabledActivities, currentIndex)
      }
    }
  }, [selectedActivity, mapEnabledActivities])

  // If no activities with GPS data, show placeholder
  if (mapEnabledActivities.length === 0) {
    return (
      <div 
        className="bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-300 dark:border-gray-600 flex items-center justify-center"
        style={{ height }}
      >
        <div className="text-center p-8">
          <AtlasIcon name="map" className="mx-auto mb-4 h-12 w-12 text-[var(--route-green)]" />
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            {t('map.noGpsActivities')}
          </h3>
          <p className="text-gray-500 dark:text-gray-400">
            {t('map.noGpsActivitiesCopy')}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      {showControls && mapEnabledActivities.length > 1 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex w-full items-center sm:w-auto">
            <ActivitySelector
              selectedActivity={selectedActivity}
              onActivitySelect={(activity) => setSelectedActivityId(activity?.id ?? null)}
              className="w-full sm:min-w-64"
            />
          </div>
          
          <div className="text-sm text-[var(--text-muted)]">
            {selectedActivity 
              ? t('map.routeSelected', { name: activityLabel(selectedActivity.name, t) ?? '' })
              : t('map.noRouteSelected')
            }
          </div>
        </div>
      )}

      {/* Map */}
      <MapboxMap 
        activities={selectedActivity ? [selectedActivity] : []}
        height={height}
        selectedActivity={selectedActivity}
      />
      
      {/* Activity Info for Single View */}
      {showActivityInfo && selectedActivity && (
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <h4 className="mb-3 font-medium text-[var(--text-strong)]">
            <AtlasIcon name="pin" className="mr-2 inline h-4 w-4 text-[var(--route-green)]" /> {activityLabel(selectedActivity.name, t)}
          </h4>
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 sm:gap-4">
            <div>
              <span className="text-gray-500 dark:text-gray-400">{t('common.type')}:</span>
              <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                {selectedActivityType}
              </span>
            </div>
            <div>
              <span className="text-gray-500 dark:text-gray-400">{t('common.distance')}:</span>
              <span className="ml-2 font-medium">{(selectedActivity.distance / 1000).toFixed(2)}km</span>
            </div>
            <div>
              <span className="text-gray-500 dark:text-gray-400">{t('map.coordinates')}:</span>
              <span className="ml-2 inline-flex flex-wrap gap-x-1 font-mono text-xs">
                <span>{selectedActivity.start_latitude?.toFixed(4)},</span>
                <span>{selectedActivity.start_longitude?.toFixed(4)}</span>
              </span>
            </div>
            <div>
              <span className="text-gray-500 dark:text-gray-400">{t('common.date')}:</span>
              <span className="ml-2 font-medium">{new Date(selectedActivity.start_date).toLocaleDateString(dateLocale)}</span>
            </div>
            {(() => {
              const location = formatLocation(selectedActivity)
              return location.short ? (
                <div className="sm:col-span-2">
                  <span className="text-gray-500 dark:text-gray-400">{t('map.location')}:</span>
                  <span className="ml-2 font-medium" title={location.full}>
                    <AtlasIcon name="pin" className="mr-1 inline h-3.5 w-3.5 text-[var(--route-green)]" /> {location.short}
                  </span>
                </div>
              ) : null
            })()}
          </div>
        </div>
      )}
    </div>
  )
}
