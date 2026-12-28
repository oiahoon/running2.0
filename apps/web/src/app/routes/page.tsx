'use client'

import { useMemo, useState } from 'react'
import { routeActivityEffort, useRouteActivities } from '@/lib/hooks/useActivities'
import { formatPace } from '@/lib/database/models/Activity'
import { RouteTile } from '@/components/routes'
import { activityLabel, useI18n } from '@/lib/i18n'

type RouteFilter = 'all' | 'easy' | 'tempo' | 'long' | 'new' | 'year'

const filters: Array<{ id: RouteFilter; labelKey?: string }> = [
  { id: 'all', labelKey: 'common.all' },
  { id: 'easy', labelKey: 'routes.filter.easy' },
  { id: 'tempo', labelKey: 'routes.filter.tempo' },
  { id: 'long', labelKey: 'routes.filter.long' },
  { id: 'new', labelKey: 'routes.filter.new' },
  { id: 'year' },
]

const routeBatchSize = 18

export default function RouteWallGalleryPage() {
  const { t, dateLocale } = useI18n()
  const [activeFilter, setActiveFilter] = useState<RouteFilter>('all')
  const [visibleCount, setVisibleCount] = useState(routeBatchSize)
  const currentYear = new Date().getFullYear()
  const { data, isLoading, error, refetch } = useRouteActivities(120)
  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(dateLocale, { month: 'short', day: 'numeric', year: 'numeric' }),
    [dateLocale]
  )

  const routeEntries = useMemo(
    () => data?.activities.flatMap((activity) => {
      const polyline = activity.summary_polyline
      if (!polyline) return []
      return [{ activity, polyline, effort: routeActivityEffort(activity), date: new Date(activity.start_date) }]
    }) ?? [],
    [data?.activities]
  )

  const filteredEntries = useMemo(() => {
    if (activeFilter === 'all') return routeEntries
    if (activeFilter === 'new') return routeEntries.slice(0, routeBatchSize)
    return routeEntries.filter(({ date, effort }) => {
      if (activeFilter === 'year') return date.getFullYear() === currentYear
      if (activeFilter === 'tempo') return effort === 'tempo' || effort === 'hard' || effort === 'steady'
      return effort === activeFilter
    })
  }, [activeFilter, currentYear, routeEntries])
  const visibleEntries = filteredEntries.slice(0, visibleCount)

  function selectFilter(filter: RouteFilter) {
    setActiveFilter(filter)
    setVisibleCount(routeBatchSize)
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="panel route-atlas-surface">
        <div className="panel-body flex flex-col gap-4 py-5 sm:py-7 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div>
            <h1 className="text-balance text-[clamp(1.875rem,3.6vw,2.75rem)] font-extrabold leading-tight tracking-tight">
              {t('page.routes.title')}
            </h1>
            <p className="section-subtitle">{t('routes.copy')}</p>
          </div>
          <p role="status" className="text-sm font-semibold tabular-nums text-[var(--route-green)] lg:shrink-0">
            {isLoading ? t('routes.drawing') : data && t('routes.countSummary', { routes: routeEntries.length, records: data.activities.length })}
          </p>
        </div>
      </section>

      <div
        role="group"
        aria-label={t('activities.filterWorkflow')}
        className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap"
      >
        {filters.map(({ id, labelKey }) => (
          <button
            key={id}
            type="button"
            onClick={() => selectFilter(id)}
            aria-pressed={activeFilter === id}
            className={`${activeFilter === id ? 'action-primary' : 'action-secondary'} px-1 text-xs min-[390px]:text-sm sm:px-4`}
          >
            {labelKey ? t(labelKey) : currentYear}
          </button>
        ))}
      </div>

      {error ? (
        <section className="panel panel-body flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">{t('routes.failed')}</p>
          <button type="button" className="action-secondary" onClick={() => refetch()}>{t('common.retry')}</button>
        </section>
      ) : null}

      {!isLoading && !error && visibleEntries.length > 0 ? (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {visibleEntries.map(({ activity, date, effort, polyline }) => (
            <RouteTile
              key={activity.id}
              activityId={activity.id}
              title={activityLabel(activity.name, t) || activity.location_city || t('routes.archive')}
              distanceLabel={`${((activity.distance ?? 0) / 1000).toFixed(1)} km`}
              dateLabel={Number.isNaN(date.getTime()) ? t('common.unknownDate') : dateFormat.format(date)}
              paceLabel={activity.average_speed ? formatPace(activity.average_speed) : undefined}
              effort={effort}
              encodedPolyline={polyline}
            />
          ))}
        </section>
      ) : null}

      {!isLoading && !error && filteredEntries.length > routeBatchSize ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <p role="status" className="text-sm tabular-nums text-[var(--text-muted)]">
            {t('routes.showingCount', { shown: visibleEntries.length, total: filteredEntries.length })}
          </p>
          {visibleEntries.length < filteredEntries.length ? (
            <button
              type="button"
              className="action-secondary min-w-40"
              onClick={() => setVisibleCount((count) => Math.min(count + routeBatchSize, filteredEntries.length))}
            >
              {t('routes.showMore')}
            </button>
          ) : null}
        </div>
      ) : null}

      {!isLoading && !error && filteredEntries.length === 0 ? (
        <section className="panel panel-body text-center text-sm text-[var(--text-muted)]">
          <p role="status">{t('routes.empty')}</p>
          {activeFilter !== 'all' ? (
            <button type="button" className="action-secondary mt-4" onClick={() => selectFilter('all')}>
              {t('dashboard.clearFilters')}
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
