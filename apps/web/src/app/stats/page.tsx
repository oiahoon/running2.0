'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useMemo, useState } from 'react'
import { useActivityStats } from '@/lib/hooks/useActivities'
import { formatDuration } from '@/lib/database/models/Activity'
import { RouteGlyph } from '@/components/routes'
import { getEffortColor, type RouteEffort } from '@/lib/routes'
import { useI18n } from '@/lib/i18n'
import type { TrainingPoint } from '../api/stats/series'
import { ConsistencyHeatmap } from './ConsistencyHeatmap'

type MonthlyStat = {
  month: string
  activities: number
  distance: number
}

const effortOrder: RouteEffort[] = ['recovery', 'easy', 'steady', 'tempo', 'long', 'hard', 'unknown']

function spiralPosition(progress: number) {
  const angle = progress * Math.PI * 2 * 2.35 - Math.PI / 2
  const radius = 22 + progress * 118
  return { x: 150 + Math.cos(angle) * radius, y: 150 + Math.sin(angle) * radius }
}

const yearSpiralPath = Array.from({ length: 180 }, (_, index) => {
  const { x, y } = spiralPosition(index / 179)
  return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`
}).join(' ')

function formatDistanceKm(valueKm: number) {
  return `${valueKm.toFixed(1)} km`
}

function formatPace(minutesPerKm: number) {
  const seconds = Math.round(minutesPerKm * 60)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} /km`
}

function LabPanel({ title, copy, children }: { title: string; copy: string; children: React.ReactNode }) {
  return (
    <section className="panel min-w-0">
      <div className="panel-header">
        <h2 className="text-lg font-bold tracking-tight text-[var(--text-strong)]">{title}</h2>
        <p className="section-subtitle">{copy}</p>
      </div>
      <div className="panel-body">{children}</div>
    </section>
  )
}

function DistanceField({ data, year }: { data: MonthlyStat[]; year: number }) {
  const { t, dateLocale } = useI18n()
  const [selection, setSelection] = useState<number | null>(null)
  const months = useMemo(() => {
    const monthFormat = new Intl.DateTimeFormat(dateLocale, { month: 'short' })
    const byMonth = new Map(data.map((row) => [row.month, row]))
    return Array.from({ length: 12 }, (_, index) => {
      const key = `${year}-${String(index + 1).padStart(2, '0')}`
      const row = byMonth.get(key)
      return {
        month: monthFormat.format(new Date(year, index, 1)),
        activities: row?.activities ?? 0,
        distance: row?.distance ?? 0,
      }
    })
  }, [data, dateLocale, year])
  const peak = months.reduce((best, row, i) => row.distance > months[best].distance ? i : best, 0)
  const selected = selection ?? peak
  const active = months[selected]
  const maxDistance = months[peak].distance || 1

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 tabular-nums">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-medium text-[var(--text-muted)]">{active.month}</span>
          <span className="text-2xl font-semibold tracking-tight">{formatDistanceKm(active.distance)}</span>
        </div>
        <span className="text-sm text-[var(--text-muted)]">{t('common.activities')} · {active.activities}</span>
      </div>
      <div className="grid h-48 grid-cols-12 gap-1 sm:h-56 sm:gap-3">
        {months.map((item, index) => (
          <button
            key={item.month}
            type="button"
            title={`${item.month} · ${formatDistanceKm(item.distance)}`}
            aria-label={`${item.month} · ${formatDistanceKm(item.distance)} · ${t('common.activities')} ${item.activities}`}
            aria-pressed={selected === index}
            onClick={() => setSelection(index)}
            className="group flex min-w-0 flex-col items-stretch gap-2 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--route-green)]"
          >
            <span className="flex flex-1 items-end rounded-t-md bg-[var(--bg-2)]">
              <span
                className={`w-full rounded-t-md transition-colors group-hover:bg-[var(--route-green)] ${index === selected ? 'bg-[var(--route-green)]' : 'bg-[var(--route-cyan)] opacity-90 dark:opacity-65'}`}
                style={{ height: `${(item.distance / maxDistance) * 100}%`, minHeight: item.distance > 0 ? 2 : 0 }}
              />
            </span>
            <span className={`text-xs tabular-nums ${index === selected ? 'font-bold text-[var(--text-strong)]' : 'text-[var(--text-muted)]'}`}>
              <span className="sm:hidden">{index + 1}</span>
              <span className="hidden sm:inline">{item.month}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function EffortMix({ activities }: { activities: TrainingPoint[] }) {
  const { t } = useI18n()
  const items = useMemo(() => {
    const totals = new Map(effortOrder.map((effort) => [effort, { effort, count: 0, distanceKm: 0 }]))
    for (const activity of activities) {
      const item = totals.get(activity.effort)
      if (!item) continue
      item.count++
      item.distanceKm += activity.distanceKm
    }
    return Array.from(totals.values()).filter((item) => item.count > 0)
  }, [activities])
  const total = items.reduce((sum, item) => sum + item.distanceKm, 0) || 1

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.effort}>
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="font-medium">{t(`dashboard.effort.${item.effort}`)}</span>
            <span className="tabular-nums text-[var(--text-muted)]">{formatDistanceKm(item.distanceKm)} · {item.count}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-2)]">
            <div className="h-full rounded-full" style={{ width: `${(item.distanceKm / total) * 100}%`, backgroundColor: getEffortColor(item.effort) }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function WeekdayRhythm({ activities }: { activities: TrainingPoint[] }) {
  const { dateLocale } = useI18n()
  const weekdayData = useMemo(() => {
    const format = new Intl.DateTimeFormat(dateLocale, { weekday: 'short', timeZone: 'UTC' })
    const days = Array.from({ length: 7 }, (_, day) => ({
      label: format.format(Date.UTC(2023, 0, day + 1)),
      distanceKm: 0,
    }))
    for (const activity of activities) {
      days[new Date(activity.day).getUTCDay()].distanceKm += activity.distanceKm
    }
    return days
  }, [activities, dateLocale])
  const maxDistance = Math.max(...weekdayData.map((item) => item.distanceKm), 1)

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-4 text-sm">
      {weekdayData.map((item) => (
        <div key={item.label} className="contents">
          <div className="text-[var(--text-muted)]">{item.label}</div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-2)]">
            <div className="h-full rounded-full bg-[var(--route-cyan)]" style={{ width: `${(item.distanceKm / maxDistance) * 100}%` }} />
          </div>
          <div className="text-right font-medium tabular-nums">{formatDistanceKm(item.distanceKm)}</div>
        </div>
      ))}
    </div>
  )
}

function RouteDiversity({ activities }: { activities: TrainingPoint[] }) {
  const { t } = useI18n()
  const samples = activities.filter((item) => item.polyline)
  if (!samples.length) return <p className="text-sm text-[var(--text-muted)]">{t('stats.noRouteDiversity')}</p>

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {samples.map((activity) => (
        <Link
          href={`/activities/${activity.id}`}
          key={activity.id}
          className="group min-w-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--route-green)]"
        >
          <div className="aspect-[4/3] overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--route-canvas)] transition-colors group-hover:border-[var(--route-green)]">
            <RouteGlyph
              encodedPolyline={activity.polyline}
              effort={activity.effort}
              padding={26}
              strokeWidth={3}
              maxPoints={140}
              animate={false}
              label={t('stats.routeSampleLabel', { name: activity.name || t('dashboard.routeShape') })}
            />
          </div>
          <div className="mt-2 text-sm font-semibold tabular-nums">{formatDistanceKm(activity.distanceKm)}</div>
          <div className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">{activity.day}</div>
        </Link>
      ))}
    </div>
  )
}

function YearSpiral({ activities, year }: { activities: TrainingPoint[]; year: number }) {
  const { t } = useI18n()
  const points = useMemo(() => {
    const start = Date.UTC(year, 0, 1)
    const span = Date.UTC(year, 11, 31) - start
    return activities.map((item) => ({
      ...spiralPosition((Date.parse(item.day) - start) / span),
      item,
    }))
  }, [activities, year])

  return (
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <svg viewBox="-5 -5 310 310" role="img" aria-label={t('stats.yearSpiral')} className="mx-auto aspect-square w-full max-w-60">
        <path d={yearSpiralPath} fill="none" stroke="var(--line-strong)" strokeWidth="1" />
        {points.map(({ x, y, item }) => (
          <circle
            key={item.id}
            cx={x}
            cy={y}
            r={Math.max(3, Math.min(12, item.distanceKm * 0.65))}
            fill={getEffortColor(item.effort)}
            opacity="0.82"
          >
            <title>{item.name || item.day} · {formatDistanceKm(item.distanceKm)}</title>
          </circle>
        ))}
      </svg>
      <div className="space-y-4">
        <div>
          <div className="route-atlas-label">{t('stats.constellation')}</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{points.length}</div>
          <p className="section-subtitle">{t('stats.constellationCopy')}</p>
        </div>
        <div>
          <div className="route-atlas-label">{t('stats.orbitDistance')}</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {formatDistanceKm(activities.reduce((total, item) => total + item.distanceKm, 0))}
          </div>
        </div>
      </div>
    </div>
  )
}

function StatsLoading() {
  const { t } = useI18n()
  return (
    <section className="panel">
      <div role="status" className="panel-body text-sm text-[var(--text-muted)]">{t('stats.assembling')}</div>
    </section>
  )
}

function YearlyStats() {
  const { t } = useI18n()
  const currentYear = new Date().getFullYear()
  const requestedYear = useSearchParams().get('year') ?? ''
  const selectedYear = /^[1-9]\d{3}$/.test(requestedYear) ? Number(requestedYear) : currentYear
  const { data: yearStats, isLoading, isError, refetch } = useActivityStats(selectedYear, undefined, undefined, { includeSeries: true })
  const yearOptions = Array.from(new Set<number>([currentYear, selectedYear, ...(yearStats?.years ?? [])])).sort((a, b) => b - a)
  const stats = yearStats?.basicStats
  const activities: TrainingPoint[] = yearStats?.series ?? []
  const { longestRun, fastestPace, mostElevation } = yearStats?.personalRecords || {}
  const summary = [
    { label: t('common.distance'), value: formatDistanceKm(stats?.total_distance ?? 0) },
    { label: t('common.activities'), value: stats?.total_activities },
    { label: t('common.time'), value: formatDuration(stats?.total_time) },
    { label: t('stats.elevation'), value: `${Math.round(stats?.total_elevation || 0)} m` },
  ]
  const records = [
    { label: t('dashboard.longest'), name: longestRun?.name || t('common.noRecord'), value: longestRun ? formatDistanceKm(longestRun.distance / 1000) : '—' },
    { label: t('stats.fastestPace'), name: fastestPace?.name || t('stats.noPaceRecord'), value: fastestPace?.pace_per_km ? formatPace(fastestPace.pace_per_km) : '—' },
    { label: t('stats.mostClimb'), name: mostElevation?.name || t('stats.noClimbRecord'), value: mostElevation ? `${Math.round(mostElevation.total_elevation_gain)} m` : '—' },
  ]

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="panel">
        <div className="panel-header flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 basis-80">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t('page.stats.title')}</h1>
            <p className="section-subtitle max-w-2xl">{t('stats.copy')}</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="route-atlas-label" htmlFor="stats-year">{t('common.year')}</label>
            <select
              id="stats-year"
              value={selectedYear}
              onChange={(event) => {
                const url = new URL(window.location.href)
                url.searchParams.set('year', event.target.value)
                window.history.pushState(null, '', url)
              }}
              className="rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] py-2 pl-3 pr-9 font-semibold tabular-nums text-[var(--text-strong)] focus:border-[var(--route-green)] focus:ring-[var(--route-green)]"
            >
              {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
        </div>
        <dl className="panel-body grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4">
          {summary.map(({ label, value }) => (
            <div key={label}>
              <dt className="metric-label">{label}</dt>
              <dd className="mt-1 text-[clamp(1.0625rem,4.65vw,1.875rem)] font-semibold tracking-tight tabular-nums sm:text-xl md:text-2xl lg:text-3xl">{stats ? value : '—'}</dd>
            </div>
          ))}
        </dl>
      </section>

      {isError ? (
        <section className="panel">
          <div role="alert" className="panel-body flex flex-wrap items-center justify-between gap-3 text-sm">
            {t('stats.failed')}
            <button type="button" className="action-secondary" onClick={() => refetch()}>{t('common.retry')}</button>
          </div>
        </section>
      ) : null}

      {isLoading ? <StatsLoading /> : null}

      {stats && !stats.total_activities ? (
        <section className="panel">
          <div className="panel-body text-sm text-[var(--text-muted)]">{t('activities.empty')}</div>
        </section>
      ) : null}

      {stats?.total_activities > 0 ? (
        <>
          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <LabPanel title={t('stats.distanceField')} copy={t('stats.distanceFieldCopy')}>
              <DistanceField key={selectedYear} data={yearStats.monthlyStats} year={selectedYear} />
            </LabPanel>
            <LabPanel title={t('stats.effortMix')} copy={t('stats.effortMixCopy')}>
              <EffortMix activities={activities} />
            </LabPanel>
          </section>

          <LabPanel title={t('stats.heatmap')} copy={t('stats.heatmapCopy')}>
            <ConsistencyHeatmap key={selectedYear} data={yearStats.dailyStats} year={selectedYear} />
          </LabPanel>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <LabPanel title={t('stats.weekdayRhythm')} copy={t('stats.weekdayRhythmCopy')}>
              <WeekdayRhythm activities={activities} />
            </LabPanel>
            <LabPanel title={t('stats.yearSpiral')} copy={t('stats.yearSpiralCopy')}>
              <YearSpiral activities={activities} year={selectedYear} />
            </LabPanel>
          </section>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <LabPanel title={t('stats.routeDiversity')} copy={t('stats.routeDiversityCopy')}>
              <RouteDiversity activities={activities} />
            </LabPanel>
            <LabPanel title={t('stats.recordsStrip')} copy={t('stats.recordsStripCopy')}>
              <dl className="divide-y divide-[var(--line)]">
                {records.map(({ label, name, value }) => (
                  <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
                    <dt className="text-sm font-semibold">{label}</dt>
                    <dd className="row-span-2 text-xl font-semibold tracking-tight tabular-nums">{value}</dd>
                    <dd className="truncate text-sm text-[var(--text-muted)]" title={name}>{name}</dd>
                  </div>
                ))}
              </dl>
            </LabPanel>
          </section>
        </>
      ) : null}
    </div>
  )
}

export default function StatsPage() {
  return (
    <Suspense fallback={<StatsLoading />}>
      <YearlyStats />
    </Suspense>
  )
}
