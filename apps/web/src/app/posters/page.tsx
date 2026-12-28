'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import { type RouteActivity, routeActivityEffort, useRouteActivities } from '@/lib/hooks/useActivities'
import { RouteGlyph } from '@/components/routes'
import { calculateRouteFingerprint } from '@/lib/routes'
import { useI18n } from '@/lib/i18n'
import { runnerImage, runners } from '@/lib/runnerMuses'
import { RunnerRelay } from '@/components/RunnerRelay'
import { formatDuration } from '@/lib/database/models/Activity'

type PosterMode = 'month' | 'week'

function periodKey(activity: RouteActivity, mode: PosterMode) {
  const date = new Date(activity.start_date)
  if (Number.isNaN(date.getTime())) return 'unknown'
  if (mode === 'month') return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

  const start = new Date(date)
  start.setDate(date.getDate() - date.getDay())
  return `${start.getFullYear()}-W${String(Math.ceil((dayOfYear(start) + 1) / 7)).padStart(2, '0')}`
}

function dayOfYear(date: Date) {
  const start = new Date(date.getFullYear(), 0, 0)
  return Math.floor((date.getTime() - start.getTime()) / 86400000)
}

function formatPeriodLabel(key: string, mode: PosterMode, dateLocale: string, t: (key: string, vars?: Record<string, string | number>) => string) {
  if (key === 'unknown') return t('posters.unknownPeriod')
  if (mode === 'week') {
    const [year, week] = key.split('-W')
    return t('posters.weekLabel', { year, week })
  }
  const parsed = new Date(`${key}-01T00:00:00`)
  return parsed.toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })
}

function stableIndex(seed: string, length: number) {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  }
  return hash % length
}

function isWalkLikePeriod(items: RouteActivity[], averageSpeedMetersPerSecond: number) {
  const walkLikeCount = items.filter((activity) => {
    const type = String(activity.type || '').toLowerCase()
    return type.includes('walk') || type.includes('hike')
  }).length

  if (walkLikeCount >= Math.ceil(items.length / 2)) return true
  return averageSpeedMetersPerSecond > 0 && averageSpeedMetersPerSecond < 2.35
}

export default function PostersPage() {
  const { t, dateLocale } = useI18n()
  const [mode, setMode] = useState<PosterMode>('month')
  const { data, isLoading, error, refetch } = useRouteActivities(240)
  const periods = useMemo(() => {
    const buckets = new Map<string, RouteActivity[]>()
    data?.activities.forEach((activity) => {
      if (!activity.summary_polyline) return
      const key = periodKey(activity, mode)
      const bucket = buckets.get(key)
      if (bucket) bucket.push(activity)
      else buckets.set(key, [activity])
    })
    return Array.from(buckets.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 6)
      .map(([key, items]) => {
        const meters = items.reduce((sum, item) => sum + (item.distance ?? 0), 0)
        const seconds = items.reduce((sum, item) => sum + (item.moving_time ?? 0), 0)
        const speed = seconds ? meters / seconds : items[0].average_speed ?? 0
        const runner = runners[stableIndex(key, runners.length)]
        const background = runnerImage(runner, isWalkLikePeriod(items, speed) ? 'cheer' : 'run')
        const shapes = items.map(item => ({ encodedPolyline: item.summary_polyline ?? undefined }))
        const fingerprints = shapes.map(shape => calculateRouteFingerprint(shape)).filter(Boolean)
        const complexity = fingerprints.reduce((sum, fp) => sum + (fp?.complexity ?? 0), 0)
        return {
          key, meters, seconds, background, count: items.length,
          score: Math.round(100 * complexity / Math.max(fingerprints.length, 1)),
          shape: shapes[0], ghosts: shapes.slice(1, 7), effort: routeActivityEffort(items[0]),
        }
      })
  }, [mode, data?.activities])

  return (
    <div className="space-y-6">
      <section className="panel route-atlas-surface">
        <div className="panel-body grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-4 sm:gap-x-6">
          <div>
            <div className="route-atlas-label">{t('posters.kicker')}</div>
            <h1 className="section-title mt-2 text-[clamp(1.125rem,5.6vw,1.5rem)] sm:text-3xl lg:text-4xl">{t('posters.title')}</h1>
            <p className="section-subtitle">{t('posters.copy')}</p>
          </div>
          <div className="sm:row-span-2"><RunnerRelay start="mugi" /></div>
          <div className="col-span-2 flex gap-2 sm:col-span-1">
            {(['month', 'week'] as const).map(option => (
              <button key={option} aria-pressed={mode === option} onClick={() => setMode(option)}
                className={mode === option ? 'action-primary' : 'action-secondary'}>
                {t(option === 'month' ? 'posters.monthly' : 'posters.weekly')}
              </button>
            ))}
          </div>
        </div>
      </section>
      {isLoading && <p className="section-subtitle" role="status">{t('posters.composing')}</p>}
      {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
        {t('posters.failed')}<button className="action-secondary" onClick={() => refetch()}>{t('common.retry')}</button>
      </div>}
      {data && periods.length === 0 && <p className="section-subtitle">{t('dashboard.noRoutesYet')}</p>}
      <section className="grid gap-5 md:grid-cols-2 min-[1360px]:grid-cols-3">
        {periods.map((period) => {
          const label = formatPeriodLabel(period.key, mode, dateLocale, t)
          const metrics = [
            [t('common.distance'), `${(period.meters / 1000).toFixed(1)} km`],
            [t('common.time'), formatDuration(period.seconds)],
            [t('posters.shape'), period.score],
          ]
          return (
            <article key={period.key} className="panel route-gallery-card relative overflow-hidden p-4 sm:p-6">
              <div className="route-atlas-label">RUN2 / {mode === 'month' ? t('posters.monthlyPoster') : t('posters.weeklyPoster')}</div>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{label}</h2>
                <span className="text-sm font-semibold text-[var(--route-green)]">{t('posters.routes', { count: period.count })}</span>
              </div>
              <div className="relative mt-5 aspect-[320/220] overflow-hidden rounded-xl bg-[var(--route-canvas)]">
                <RouteGlyph route={period.shape} ghostRoutes={period.ghosts} effort={period.effort}
                  padding={30} strokeWidth={4} maxPoints={360} animate={false}
                  label={t('posters.routePosterLabel', { period: label })} />
                <Image unoptimized src={period.background} alt="" width={480} height={640} loading="lazy"
                  className="pointer-events-none absolute bottom-2 right-1 h-[44%] w-auto object-contain opacity-[0.16] dark:opacity-20" />
              </div>
              <dl className="relative mt-5 grid grid-cols-[1fr_1fr_auto] gap-2 leading-snug">
                {metrics.map(([title, value]) => (
                  <div key={title}>
                    <dt className="metric-label">{title}</dt>
                    <dd className="mt-1 text-[clamp(0.95rem,4vw,1.25rem)] font-semibold tabular-nums tracking-tight">{value}</dd>
                  </div>
                ))}
              </dl>
              {period.ghosts.length > 0 && <p className="section-subtitle relative">{t('posters.artifactCopy')}</p>}
            </article>
          )
        })}
      </section>
    </div>
  )
}
