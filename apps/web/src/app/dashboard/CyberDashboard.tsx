'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  ArrowRightIcon, ArrowTrendingUpIcon, ChevronDownIcon, ChevronLeftIcon,
  ChevronRightIcon, ClockIcon, HeartIcon, MapIcon, MapPinIcon,
} from '@heroicons/react/24/outline'
import type { DashboardData, DashboardRoute } from '@/app/api/dashboard/route'
import { RouteGlyph } from '@/components/routes'
import { RunnerIllustration } from '@/components/RunnerIllustration'
import { formatDuration, formatPace } from '@/lib/database/models/Activity'
import { activityLabel, useI18n } from '@/lib/i18n'
import { getEffortColor } from '@/lib/routes'
import styles from './Dashboard.module.css'

const filters = {
  all: 'common.all', easy: 'dashboard.filterEasy', tempo: 'dashboard.filterTempo',
  long: 'dashboard.filterLong', new: 'dashboard.filterNew',
} as const

function distance(meters: number) {
  return `${(meters / 1000).toFixed(1)} km`
}

function formatDate(route: DashboardRoute, locale: string, compact = false) {
  return new Date(route.date).toLocaleDateString(locale, {
    month: 'short', day: 'numeric', weekday: 'short', year: compact ? undefined : 'numeric',
  })
}

function AnnualTotals({ summary }: { summary: DashboardData['summary'] }) {
  const { t } = useI18n()
  const metrics = [
    [t('common.distance'), distance(summary.distance)],
    [t('common.activities'), summary.activities],
    [t('common.time'), formatDuration(summary.duration)],
    [t('stats.elevation'), `${Math.round(summary.elevation)} m`],
  ]
  return (
    <dl className={styles.metrics}>
      {metrics.map(([label, value]) => (
        <div key={label}>
          <dt className="metric-label">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function ActivityPreview({ route, latest }: { route: DashboardRoute; latest: boolean }) {
  const { dateLocale, t } = useI18n()
  const name = activityLabel(route.name, t)
  const title = route.city || name || t('dashboard.untitledRun')
  const stats = [
    { icon: MapIcon, label: t('common.distance'), value: distance(route.distance) },
    { icon: MapPinIcon, label: t('common.pace'), value: formatPace(route.speed ?? undefined) },
    { icon: ClockIcon, label: t('common.time'), value: formatDuration(route.duration) },
    { icon: ArrowTrendingUpIcon, label: t('stats.elevation'), value: `+${Math.round(route.elevation)} m` },
    { icon: HeartIcon, label: t('activityDetail.heartRate'), value: route.heartRate ? `${Math.round(route.heartRate)} bpm` : '—' },
  ]
  return (
    <>
      <div className={styles.details}>
        <div className="route-atlas-label text-[var(--route-green)]">{t(latest ? 'dashboard.latestActivity' : 'dashboard.selected')}</div>
        <h2 className="mt-2 text-balance text-2xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">{title}</h2>
        {name && name !== title && <p className="mt-1 break-words text-sm">{name}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
          <time dateTime={route.date}>{formatDate(route, dateLocale)}</time>
          <span className="font-semibold" style={{ color: getEffortColor(route.effort) }}>{t(`dashboard.effort.${route.effort}`)}</span>
        </div>
      </div>
      <div className={styles.map}>
        <RouteGlyph
          key={route.id} encodedPolyline={route.polyline} effort={route.effort}
          width={520} height={460} padding={54} maxPoints={420} strokeWidth={5} loop
          label={`${title} ${t('dashboard.routeShape')}`}
        />
      </div>
      <div className={styles.readings}>
        <dl>
          {stats.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center justify-between gap-2 border-t border-[var(--line)] py-2.5">
              <dt className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
                <Icon className="h-4 w-4 text-[var(--route-green)]" aria-hidden="true" />{label}
              </dt>
              <dd className="text-sm font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/activities/${route.id}`} className="action-secondary flex-1 gap-2">
            {t('dashboard.viewActivity')}<ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
          <a href="#route-list" className="action-ghost min-[1120px]:hidden" aria-label={t('dashboard.backToRoutes')}>
            <ChevronDownIcon className="h-5 w-5" />
          </a>
        </div>
      </div>
    </>
  )
}

function RouteRow({ route, selected, onSelect }: { route: DashboardRoute; selected: boolean; onSelect: () => void }) {
  const { t, dateLocale } = useI18n()
  return (
    <button type="button" className={styles.row} aria-pressed={selected} aria-controls="route-preview" onClick={onSelect}>
      <span aria-hidden="true" className="aspect-square overflow-hidden rounded-lg">
        <RouteGlyph encodedPolyline={route.polyline} effort={route.effort} width={88} height={88} padding={12}
          maxPoints={72} strokeWidth={2.5} showGrid={false} showGlow={false} animate={false} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold">{route.city || activityLabel(route.name, t) || t('dashboard.untitledRun')}</span>
        <span className="mt-1 flex flex-wrap gap-x-2 text-xs text-[var(--text-muted)]">
          <time dateTime={route.date}>{formatDate(route, dateLocale, true)}</time>
          <span style={{ color: getEffortColor(route.effort) }}>{t(`dashboard.effort.${route.effort}`)}</span>
        </span>
      </span>
      <span className="text-right tabular-nums">
        <span className="block text-sm font-bold">{distance(route.distance)}</span>
        <span className="mt-1 block text-xs text-[var(--text-muted)]">{formatPace(route.speed ?? undefined)}</span>
      </span>
    </button>
  )
}

export function CyberDashboard() {
  const { t } = useI18n()
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const headline = t('dashboard.headline').split(/(?<=[，、])/)
  const preview = useRef<HTMLElement>(null)
  const { data, isPlaceholderData, isError, refetch } = useQuery({
    queryKey: ['activities', 'dashboard', year, filter, page],
    queryFn: async ({ signal }): Promise<DashboardData> => {
      const response = await fetch(`/api/dashboard?year=${year}&filter=${filter}&page=${page}`, { signal })
      if (!response.ok) throw new Error('Dashboard unavailable')
      return response.json()
    },
    staleTime: 120_000,
    placeholderData: keepPreviousData,
  })
  const selected = data?.routes.find((route) => route.id === selectedId) ?? data?.routes[0]
  const years = Array.from(new Set([currentYear, ...(data?.years ?? [])]))
  const hasRoutes = Boolean(data?.summary.routes)
  const otherYear = data?.years.find((option) => option !== year)
  function changeFilter(nextYear: number, nextFilter: string, nextPage = 1) {
    setYear(nextYear)
    setFilter(nextFilter)
    setPage(nextPage)
    setSelectedId(null)
  }
  function selectRoute(id: number) {
    setSelectedId(id)
    if (window.matchMedia('(max-width: 1119px)').matches) {
      preview.current?.focus({ preventScroll: true })
      preview.current?.scrollIntoView({ block: 'start' })
    }
  }
  function clearFilters() {
    changeFilter(year, 'all')
  }

  return (
    <div className={styles.layout}>
      <section className="min-w-0">
        <div className={styles.intro}>
          <div>
            <div className="route-atlas-label text-[var(--route-green)]">{t('dashboard.overview', { year: data?.summary.year ?? year })}</div>
            <h1 className={styles.headline}>{headline.map((line) => <span key={line}>{line}</span>)}</h1>
          </div>
          <RunnerIllustration />
        </div>
        {data ? <AnnualTotals summary={data.summary} /> : <div className={styles.metrics} aria-hidden="true" />}
        <section id="route-preview" ref={preview} tabIndex={-1} aria-label={t('dashboard.routeColumn')}
          className={styles.preview} aria-busy={isPlaceholderData}>
          {selected ? <ActivityPreview route={selected} latest={filter === 'all' && page === 1 && selected === data?.routes[0]} /> : (
            <div className={styles.empty}>
              {isError ? <>
                <p role="alert">{t('routes.failed')}</p>
                <button className="action-secondary" onClick={() => refetch()}>{t('common.retry')}</button>
              </> : !data ? <p role="status">{t('dashboard.loadingCopy')}</p> : hasRoutes ? <>
                <p>{t('dashboard.noFilterMatches')}</p>
                <button className="action-secondary" onClick={clearFilters}>{t('dashboard.clearFilters')}</button>
              </> : <>
                <p>{t('dashboard.noRoutesYet')}</p>
                {otherYear ? (
                  <button className="action-secondary" onClick={() => changeFilter(otherYear, 'all')}>
                    {t('dashboard.overview', { year: otherYear })}
                  </button>
                ) : <Link className="action-primary" href="/sync">{t('dashboard.syncSource')}</Link>}
              </>}
            </div>
          )}
        </section>
        {data && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)] sm:gap-x-5 sm:text-sm">
            <span>{t('dashboard.gps')} <b className="ml-1 text-[var(--text-strong)]">{data.summary.routes}</b></span>
            <span>{t('dashboard.longest')} <b className="ml-1 text-[var(--text-strong)]">{data.summary.longest ? distance(data.summary.longest) : '—'}</b></span>
            <Link href={`/stats?year=${data.summary.year}`} className="ml-auto inline-flex min-h-11 items-center gap-1 font-semibold text-[var(--route-green)] hover:underline">
              {t('dashboard.summaryLink')}<ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>

      <aside id="route-list" className={styles.ledger}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">{t('dashboard.recentRoutes')}</h2>
          <select aria-label={t('common.year')} className="action-secondary" value={year}
            onChange={(event) => changeFilter(Number(event.target.value), 'all')}>
            {years.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <p className="section-subtitle">{t('dashboard.recentLedgerCopy')}</p>
        <div className={styles.filters}>
          {Object.entries(filters).map(([key, label]) => (
            <button key={key} type="button" onClick={() => changeFilter(year, key)} aria-pressed={filter === key}>{t(label)}</button>
          ))}
        </div>
        <div aria-busy={isPlaceholderData} className={styles.list}>
          {data?.routes.map((route) => (
            <RouteRow key={route.id} route={route} selected={selected?.id === route.id} onSelect={() => selectRoute(route.id)} />
          ))}
          {data && !selected && <div className="py-6 text-sm text-[var(--text-muted)]">
            {hasRoutes ? t('dashboard.noFilterMatches') : t('dashboard.noRoutesYet')}
            {hasRoutes && <button type="button" onClick={clearFilters} className="action-secondary mt-3 block">{t('dashboard.clearFilters')}</button>}
          </div>}
        </div>
        {data && selected && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
            <span className="text-sm tabular-nums text-[var(--text-muted)]" role="status">
              {t('dashboard.range', { first: data.offset + 1, last: data.offset + data.routes.length, total: data.total })}
            </span>
            <div className="flex items-center gap-2">
              <button className="action-ghost disabled:opacity-40" aria-label={t('activities.previous')}
                disabled={isPlaceholderData || data.page <= 1} onClick={() => changeFilter(year, filter, data.page - 1)}>
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
              <button className="action-ghost disabled:opacity-40" aria-label={t('activities.next')}
                disabled={isPlaceholderData || data.page >= data.pages} onClick={() => changeFilter(year, filter, data.page + 1)}>
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
        <Link href="/routes" className="action-secondary mt-5 w-full gap-2">
          {t('dashboard.openGallery')}<ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
        </Link>
      </aside>
    </div>
  )
}
