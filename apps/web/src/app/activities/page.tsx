'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowPathIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useActivities, type RouteActivity } from '@/lib/hooks/useActivities'
import { formatDuration, formatPace, type ActivityType } from '@/lib/database/models/Activity'
import { getDefaultActivityTypes } from '@/lib/config/activityTypes'
import { activityLabel, useI18n } from '@/lib/i18n'
import styles from './activities.module.css'

type TypeFilter = 'all' | ActivityType
type ActivityRow = Pick<RouteActivity, 'id' | 'name' | 'type' | 'start_date' | 'distance' | 'moving_time' | 'average_speed'> & {
  source: string
}

const typeOptions: TypeFilter[] = ['all', 'Run', 'Walk', 'Hike', 'Ride', 'Swim', 'WeightTraining', 'Rowing']
const initialQuery = { search: '', type: 'all' as TypeFilter, page: 1 }
const columns = ['date', 'name', 'type', 'distance', 'duration', 'pace', 'source']

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid min-w-0 grid-rows-[1fr_auto] gap-1">
      <dt className="text-balance text-xs font-medium leading-4 text-[var(--text-muted)]">{label}</dt>
      <dd className="text-[clamp(0.875rem,4.4vw,1.375rem)] font-bold tabular-nums tracking-tight">{value}</dd>
    </div>
  )
}

// One table and one focusable link per record across both layouts.
const ActivityTable = memo(function ActivityTable({ rows }: { rows: ActivityRow[] }) {
  const { t, dateLocale } = useI18n()
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(dateLocale), [dateLocale])

  return (
    <table className={styles.records} aria-labelledby="activities-heading">
      <thead className="max-lg:sr-only">
        <tr>
          {columns.map((column) => <th key={column} scope="col">{t(`common.${column}`)}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((activity) => {
          const date = new Date(activity.start_date)
          const typeKey = `activity.type.${activity.type}`
          const typeLabel = t(typeKey)
          return (
            <tr key={activity.id}>
              <td className={styles.date}>{Number.isNaN(date.getTime()) ? t('common.unknownDate') : dateFormat.format(date)}</td>
              <td className={styles.name}>
                <Link href={`/activities/${activity.id}`} prefetch={false}>
                  {activityLabel(activity.name, t) || t('activityDetail.untitled')}
                </Link>
              </td>
              <td className={styles.type}>{typeLabel === typeKey ? activity.type : typeLabel}</td>
              <td className={styles.distance}>
                <span aria-hidden="true">{t('common.distance')}</span>
                {((activity.distance ?? 0) / 1000).toFixed(1)} km
              </td>
              <td className={styles.duration}>
                <span aria-hidden="true">{t('common.duration')}</span>
                {formatDuration(activity.moving_time ?? 0)}
              </td>
              <td className={styles.pace}>
                <span aria-hidden="true">{t('common.pace')}</span>
                {formatPace(Math.max(0, activity.average_speed ?? 0))}
              </td>
              <td className={styles.source}>{activity.source || '—'}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
})

export default function ActivitiesPage() {
  const { t } = useI18n()
  const [searchTerm, setSearchTerm] = useState('')
  const [query, setQuery] = useState(initialQuery)
  const heading = useRef<HTMLHeadingElement>(null)
  const search = searchTerm.trim()

  // Change the search and page together so we never fetch page one of the old query.
  useEffect(() => {
    if (search === query.search) return
    const timer = window.setTimeout(() => {
      setQuery((current) => ({ ...current, search, page: 1 }))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search, query.search])

  const filters = useMemo(() => ({
    search: query.search || undefined,
    type: query.type === 'all' ? getDefaultActivityTypes() : [query.type],
  }), [query.search, query.type])

  const { data, isLoading, error, refetch } = useActivities(filters, query.page, 20)
  const rows: ActivityRow[] | undefined = data?.activities
  const pagination = data?.pagination
  const summary = useMemo(() => rows?.reduce((total, row) => ({
    meters: total.meters + (row.distance ?? 0),
    seconds: total.seconds + (row.moving_time ?? 0),
  }), { meters: 0, seconds: 0 }), [rows])

  function changePage(page: number) {
    setQuery((current) => ({ ...current, page }))
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="panel route-atlas-surface">
        <div className="panel-body grid items-center gap-5 py-5 sm:py-7 lg:grid-cols-[1fr_minmax(26rem,auto)]">
          <div>
            <h1 className="text-balance text-[clamp(1.875rem,3.6vw,2.75rem)] font-extrabold leading-tight tracking-tight">
              {t('activities.title')}
            </h1>
            <p className="section-subtitle">{t('activities.copy')}</p>
          </div>
          <dl className="grid grid-cols-3 gap-2 border-t pt-4 sm:gap-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <Metric label={t('activities.recordsPage')} value={rows ? String(rows.length) : '—'} />
            <Metric label={t('activities.distancePage')} value={summary ? `${(summary.meters / 1000).toFixed(1)} km` : '—'} />
            <Metric label={t('activities.durationPage')} value={summary ? formatDuration(summary.seconds) : '—'} />
          </dl>
        </div>
      </section>

      <div role="search" aria-label={t('activities.filterWorkflow')} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_12rem_auto] sm:gap-3">
        <div className="relative col-span-2 min-w-0 sm:col-span-1">
          <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchTerm}
            aria-label={t('activities.searchPlaceholder')}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('activities.searchPlaceholder')}
            className={`${styles.control} placeholder:text-sm placeholder:text-[var(--text-muted)]`}
          />
        </div>
        <select
          value={query.type}
          aria-label={t('common.type')}
          onChange={(e) => setQuery({ search, type: e.target.value as TypeFilter, page: 1 })}
          className={styles.control}
        >
          {typeOptions.map((type) => (
            <option key={type} value={type}>{t(`activity.type.${type}`)}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            setSearchTerm('')
            setQuery(initialQuery)
          }}
          title={t('activities.resetFilters')}
          className="action-secondary h-11 min-w-11 px-3"
        >
          <ArrowPathIcon aria-hidden="true" className="h-5 w-5 sm:hidden" />
          <span className="sr-only sm:not-sr-only">{t('activities.resetFilters')}</span>
        </button>
      </div>

      <section className="panel" aria-busy={isLoading || query.search !== search}>
        <div className="panel-header flex flex-wrap items-center justify-between gap-2">
          <h2 id="activities-heading" tabIndex={-1} ref={heading} className="text-lg font-bold tracking-tight outline-none">{t('activities.table')}</h2>
          <span role="status" className="text-sm tabular-nums text-[var(--text-muted)]">
            {isLoading ? t('activities.loading') : pagination && t('activities.totalRuns', { total: pagination.total })}
          </span>
        </div>
        {error ? (
          <div className="panel-body flex flex-wrap items-center justify-between gap-3">
            <p role="alert" className="text-sm text-[var(--route-red)]">{t('activities.failed')}</p>
            <button type="button" className="action-secondary" onClick={() => refetch()}>{t('common.retry')}</button>
          </div>
        ) : null}
        {!error && rows?.length === 0 ? (
          <p role="status" className="panel-body text-sm text-[var(--text-muted)]">{t('activities.empty')}</p>
        ) : null}
        {rows && rows.length > 0 ? <ActivityTable rows={rows} /> : null}
      </section>

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => changePage(query.page - 1)}
            disabled={!pagination.hasPrev || query.search !== search}
            className="action-secondary disabled:opacity-50"
          >
            {t('activities.previous')}
          </button>
          <span className="text-center text-sm tabular-nums text-[var(--text-muted)]">
            {t('activities.pageXofY', { page: pagination.page, totalPages: pagination.totalPages })}
          </span>
          <button
            type="button"
            onClick={() => changePage(query.page + 1)}
            disabled={!pagination.hasNext || query.search !== search}
            className="action-secondary disabled:opacity-50"
          >
            {t('activities.next')}
          </button>
        </div>
      ) : null}
    </div>
  )
}
