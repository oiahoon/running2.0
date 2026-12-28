import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '@/lib/i18n'

type DailyStat = {
  date: string
  distance: number
}

const dayMs = 86_400_000
const gap = 4
const weekRows = 'repeat(7, var(--day-size))'
const activeLevels = [30, 46, 64, 82, 100]

function cellColor(strength: number) {
  return strength ? `color-mix(in srgb, var(--route-green) ${strength}%, var(--surface))` : 'var(--bg-2)'
}

function buildCalendar(data: DailyStat[], year: number, locale: string) {
  // SQLite's DATE(start_date) groups days in UTC. Keep the chart on the
  // same calendar at midnight, in DST weeks and around the new year.
  const start = Date.UTC(year, 0, 1)
  const firstWeekday = new Date(start).getUTCDay()
  const dayCount = (Date.UTC(year + 1, 0, 1) - start) / dayMs
  const columns = Math.ceil((firstWeekday + dayCount) / 7)
  const today = Math.floor((Date.now() - start) / dayMs)
  const distances = new Map(data.map((item) => [item.date, item.distance]))
  const max = Math.max(...distances.values(), 0) || 1
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
  const weekdays = Array.from({ length: 7 }, (_, day) =>
    day % 2 ? weekdayFormat.format(start + (day - firstWeekday) * dayMs) : ''
  )
  const months = Array.from({ length: 12 }, (_, month) => {
    const date = Date.UTC(year, month, 1)
    const column = Math.floor(((date - start) / dayMs + firstWeekday) / 7)
    return { month: monthFormat.format(date), column }
  })
  const cells = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(start + dayMs * index).toISOString().slice(0, 10)
    const distance = distances.get(date) || 0
    const level = distance > 0 ? activeLevels[Math.ceil((distance / max) * activeLevels.length) - 1] : 0
    const position = index + firstWeekday
    return {
      date,
      label: `${date} · ${distance.toFixed(1)} km`,
      color: cellColor(level),
      row: position % 7,
      column: Math.floor(position / 7),
    }
  })
  const latestActivity = cells.findLastIndex((day) => distances.has(day.date))
  const lastDay = Math.min(dayCount - 1, Math.max(today, latestActivity))
  return { cells, columns, months, weekdays, lastDay, latestActivity }
}

type DayProps = {
  day: ReturnType<typeof buildCalendar>['cells'][number]
  index: number
  active: boolean
  future: boolean
  onSelect: (index: number) => void
}

// Arrow navigation changes only the previous and next cells.
const CalendarDay = memo(function CalendarDay({ day, index, active, future, onSelect }: DayProps) {
  return (
    <button
      type="button"
      title={future ? undefined : day.label}
      aria-label={future ? day.date : day.label}
      aria-pressed={active}
      disabled={future}
      tabIndex={active ? 0 : -1}
      onClick={() => onSelect(index)}
      onFocus={() => onSelect(index)}
      className="relative scroll-ml-11 rounded-[3px] border border-[var(--line)] after:absolute after:-inset-[3px] enabled:hover:border-[var(--text-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--text-strong)] disabled:opacity-25"
      style={{
        backgroundColor: day.color,
        gridColumn: day.column + 1,
        gridRow: day.row + 1,
        borderColor: active ? 'var(--text-strong)' : undefined,
      }}
    />
  )
})

// Reserve the sticky weekday column and move only the inner scroll area.
function revealSelected(node: HTMLDivElement) {
  const active = node.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
  const grid = active?.offsetParent as HTMLElement | null
  if (!grid || !active) return
  const width = node.clientWidth - grid.offsetLeft
  const left = active.offsetLeft
  const right = left + active.offsetWidth
  if (left < node.scrollLeft + 2) node.scrollLeft = left - active.offsetWidth * 2
  else if (right > node.scrollLeft + width - 2) node.scrollLeft = right - width + active.offsetWidth * 2
}

export const ConsistencyHeatmap = memo(function ConsistencyHeatmap({ data, year }: { data: DailyStat[]; year: number }) {
  const { t, dateLocale } = useI18n()
  const scrollRef = useRef<HTMLDivElement>(null)
  const { cells, columns, months, weekdays, lastDay, latestActivity } = useMemo(
    () => buildCalendar(data, year, dateLocale),
    [data, dateLocale, year]
  )
  const [selection, setSelection] = useState<number | null>(null)
  const selected = selection ?? (latestActivity >= 0 ? latestActivity : lastDay)

  useLayoutEffect(() => {
    const node = scrollRef.current
    if (!node) return
    const observer = new ResizeObserver(() => revealSelected(node))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (scrollRef.current) revealSelected(scrollRef.current)
  }, [selected])

  return (
    <div className="space-y-3">
      <div ref={scrollRef} className="data-scroll-region overflow-x-auto pb-2" role="group" aria-label={t('stats.heatmap')}>
        <div className="relative mx-auto grid w-max grid-cols-[2.5rem_auto] gap-y-1 [--day-size:14px] [@media(pointer:coarse)]:[--day-size:20px]">
          <div className="sticky left-0 z-10 bg-[var(--surface)]" />
          <div className="relative h-5 text-xs text-[var(--text-muted)]">
            {months.map(({ month, column }) => (
              <span key={month} className="absolute top-0" style={{ left: `calc(${column} * (var(--day-size) + ${gap}px))` }}>{month}</span>
            ))}
          </div>
          <div
            className="sticky left-0 z-10 grid bg-[var(--surface)] pr-2 text-[11px] leading-none text-[var(--text-muted)]"
            style={{ gridTemplateRows: weekRows, gap }}
          >
            {weekdays.map((label, index) => (
              <div key={index} className="flex items-center justify-end">{label}</div>
            ))}
          </div>
          <div
            className="relative grid"
            style={{
              gridTemplateColumns: `repeat(${columns}, var(--day-size))`,
              gridTemplateRows: weekRows,
              gap,
            }}
            onKeyDown={(event) => {
              const delta = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1, Home: -selected, End: lastDay - selected }[event.key]
              if (delta === undefined) return
              event.preventDefault()
              const next = Math.min(lastDay, Math.max(0, selected + delta))
              const button = event.currentTarget.children[next] as HTMLButtonElement
              button.focus({ preventScroll: true })
            }}
          >
            {cells.map((day, index) => (
              <CalendarDay
                key={day.date}
                day={day}
                index={index}
                active={index === selected}
                future={index > lastDay}
                onSelect={setSelection}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
        <span className="font-medium tabular-nums text-[var(--text-strong)]">{cells[selected]?.label}</span>
        <div className="flex items-center gap-1.5">
          <span>{t('stats.less')}</span>
          {[0, ...activeLevels].map((level) => (
            <span
              key={level}
              className="size-3.5 rounded-[3px] border border-[var(--line)]"
              style={{ backgroundColor: cellColor(level) }}
            />
          ))}
          <span>{t('stats.more')}</span>
        </div>
      </div>
    </div>
  )
})
