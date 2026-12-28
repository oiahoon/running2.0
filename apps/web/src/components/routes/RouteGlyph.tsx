'use client'

import { memo, useMemo } from 'react'
import {
  type EffortInput,
  getEffortColor,
  normalizeRoute,
  pointsToPath,
  resolveRoutePoints,
  type RouteData,
  type RouteEffort,
  type RoutePoint,
  samplePoints,
} from '../../lib/routes'
import { useI18n } from '../../lib/i18n'

const EMPTY_GHOST_ROUTES: Array<RouteData | null | undefined> = []

function classNames(...classes: Array<string | false | undefined>) {
  return classes.filter(Boolean).join(' ')
}

const RouteGrid = memo(function RouteGrid({ width, height }: { width: number; height: number }) {
  // A single path keeps galleries from mounting dozens of lines per tile.
  const lines = []
  for (let x = 0; x <= width; x += 24) lines.push(`M${x} 0V${height}`)
  for (let y = 0; y <= height; y += 24) lines.push(`M0 ${y}H${width}`)
  return <path d={lines.join('')} fill="none" stroke="var(--route-grid)" opacity="0.8" />
})

// React calls the ref cleanup when a loop is removed or replaced. Static
// thumbnails mount without observers, effects or visibility listeners.
function observePlayback(path: SVGPathElement | null) {
  const frame = path?.ownerSVGElement
  if (!path || !frame) return

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let visible = !('IntersectionObserver' in window)
  const sync = () => {
    path.style.animationPlayState = visible && !document.hidden && !reducedMotion.matches ? 'running' : 'paused'
  }
  const observer = visible ? null : new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  observer?.observe(frame)
  document.addEventListener('visibilitychange', sync)
  reducedMotion.addEventListener('change', sync)
  sync()
  return () => {
    observer?.disconnect()
    document.removeEventListener('visibilitychange', sync)
    reducedMotion.removeEventListener('change', sync)
    path.style.removeProperty('animation-play-state')
  }
}

export interface RouteGlyphProps extends EffortInput {
  route?: RouteData | null
  points?: RoutePoint[]
  encodedPolyline?: string
  ghostRoutes?: Array<RouteData | null | undefined>
  effort?: RouteEffort | string
  color?: string
  width?: number
  height?: number
  padding?: number
  maxPoints?: number
  grid?: boolean
  glow?: boolean
  ghost?: boolean
  showGrid?: boolean
  showGlow?: boolean
  animate?: boolean
  loop?: boolean
  strokeWidth?: number
  className?: string
  pathClassName?: string
  emptyLabel?: string
  showEmptyLabel?: boolean
  title?: string
  label?: string
}

function RouteGlyphComponent({
  route,
  points: suppliedPoints,
  encodedPolyline,
  ghostRoutes = EMPTY_GHOST_ROUTES,
  effort = 'unknown',
  color,
  width = 320,
  height = 220,
  padding = 24,
  maxPoints = 300,
  showGrid = true,
  showGlow = true,
  animate = true,
  loop = false,
  strokeWidth = 5,
  className,
  emptyLabel,
  showEmptyLabel = true,
  label,
}: RouteGlyphProps) {
  const { t } = useI18n()
  const routePoints = suppliedPoints ?? route?.points
  const routeEncodedPolyline = encodedPolyline ?? route?.encodedPolyline
  const path = useMemo(() => {
    const points = samplePoints(
      resolveRoutePoints(routePoints?.length ? { points: routePoints } : { encodedPolyline: routeEncodedPolyline }),
      maxPoints
    )
    return pointsToPath(normalizeRoute(points, width, height, padding))
  }, [height, maxPoints, padding, routeEncodedPolyline, routePoints, width])
  const routeColor = color ?? getEffortColor(effort)
  const hasRoute = path.length > 0
  const resolvedLabel = label || t('dashboard.routeShape')
  const resolvedEmptyLabel = emptyLabel || t('route.noShape')

  const ghostPaths = useMemo(
    () => ghostRoutes
      .slice(0, 6)
      .map((ghostRoute) => {
        const ghostPoints = samplePoints(resolveRoutePoints(ghostRoute), Math.min(maxPoints, 160))
        return pointsToPath(normalizeRoute(ghostPoints, width, height, padding))
      })
      .filter(Boolean),
    [ghostRoutes, height, maxPoints, padding, width]
  )

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={hasRoute ? resolvedLabel : resolvedEmptyLabel}
      className={classNames('block h-full w-full overflow-hidden', className)}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect width={width} height={height} rx="18" fill="var(--route-canvas)" />
      {showGrid ? <RouteGrid width={width} height={height} /> : null}

      {ghostPaths.map((ghostPath, index) => (
        <path
          key={`${ghostPath}-${index}`}
          d={ghostPath}
          fill="none"
          stroke="var(--route-ghost)"
          strokeWidth={Math.max(strokeWidth - 1.5, 1.5)}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}

      {hasRoute ? (
        <>
          {animate && loop ? (
            <path
              d={path}
              fill="none"
              stroke={routeColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.32"
              vectorEffect="non-scaling-stroke"
              className="route-glyph-loop-trail"
            />
          ) : null}
          {showGlow ? (
            <path
              d={path}
              fill="none"
              stroke={routeColor}
              strokeWidth={strokeWidth + 5}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={animate && loop ? 0.08 : 0.16}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          <path
            ref={animate && loop ? observePlayback : undefined}
            d={path}
            fill="none"
            stroke={routeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            vectorEffect="non-scaling-stroke"
            className={animate ? (loop ? 'route-glyph-path-loop' : 'route-glyph-path') : undefined}
          />
        </>
      ) : (
        <g>
          <path
            d={`M ${width * 0.22} ${height * 0.58} C ${width * 0.34} ${height * 0.34}, ${width * 0.48} ${height * 0.7}, ${width * 0.62} ${height * 0.46} S ${width * 0.82} ${height * 0.48}, ${width * 0.78} ${height * 0.65}`}
            fill="none"
            stroke="var(--route-empty)"
            strokeDasharray="6 10"
            strokeLinecap="round"
            strokeWidth={strokeWidth}
          />
          {showEmptyLabel ? (
            <text
              x={width / 2}
              y={height / 2 + 42}
              textAnchor="middle"
              fill="var(--route-empty)"
              fontSize="13"
              fontWeight="600"
            >
              {resolvedEmptyLabel}
            </text>
          ) : null}
        </g>
      )}
    </svg>
  )
}

export const RouteGlyph = memo(RouteGlyphComponent)
RouteGlyph.displayName = 'RouteGlyph'
