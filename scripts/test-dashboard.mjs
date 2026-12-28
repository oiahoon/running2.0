// Run against a running, idle local Next server. Example:
// node scripts/test-dashboard.mjs http://127.0.0.1:4010
import { isDeepStrictEqual } from 'node:util'

const base = new URL(process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:4010')
const pageSize = 5
const efforts = ['easy', 'steady', 'tempo', 'hard', 'long', 'recovery', 'unknown']

// Never include individual activity fields, coordinates or response bodies in failures.
function check(condition, message) {
  if (!condition) throw new Error(message)
}

check(['http:', 'https:'].includes(base.protocol) &&
  ['127.0.0.1', '[::1]', 'localhost'].includes(base.hostname), 'Use a local Next server')

async function get(endpoint, params = {}, status = 200) {
  const url = new URL('/api/' + endpoint, base)
  url.search = new URLSearchParams(params)
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
  check(response.status === status, `${endpoint} ${url.search} expected HTTP ${status}, got ${response.status}`)
  return response.json().catch(() => { throw new Error(endpoint + ' returned invalid JSON') })
}

// /activities ranges use lexical timestamps. Include the adjacent days before
// selecting the UTC calendar year used by SQLite strftime in /stats.
function utcYear(date) {
  const utc = /(?:Z|[+-]\d\d:\d\d)$/i.test(date) ? date : date + 'Z'
  return new Date(utc).getUTCFullYear()
}

async function referenceRoutes(year, count) {
  const rows = []
  const limit = 100
  for (let page = 1; ; page++) {
    const { activities } = await get('activities', {
      view: 'routes', startDate: `${year - 1}-12-31`, endDate: `${year + 1}-01-02`, page, limit,
    })
    rows.push(...activities.filter(row => utcYear(row.start_date) === year))
    check(rows.length <= count, 'Too many activities for this year')
    if (activities.length < limit) break
  }
  check(rows.length === count && new Set(rows.map(row => row.id)).size === count,
    'Annual activity count or uniqueness mismatch')
  // /activities summary.withGps counts start coordinates, not usable route lines.
  return rows.filter(row => row.summary_polyline).sort((a, b) =>
    a.start_date === b.start_date ? b.id - a.id : a.start_date < b.start_date ? 1 : -1)
}

const initial = await get('dashboard')
const { years } = initial
const { basicStats: history } = await get('stats')
check(initial.summary.year === new Date().getFullYear() && initial.page === 1, 'Unexpected defaults')
check(years.every((year, i) => Number.isInteger(year) && (!i || year < years[i - 1])),
  'Years must be distinct and descending')
check(history.total_activities
  ? years[0] === utcYear(history.last_activity) && years.at(-1) === utcYear(history.first_activity)
  : years.length === 0, 'Year range differs from /stats')

async function testYear(year) {
  const { basicStats: stats } = await get('stats', { year })
  const expected = await referenceRoutes(year, stats.total_activities)
  const { summary } = await get('dashboard', { year })
  const km = meters => Math.round(meters / 1000 * 100) / 100
  check([summary.distance, summary.longest, summary.elevation].every(Number.isFinite) &&
    summary.year === year && summary.activities === stats.total_activities &&
    summary.duration === (stats.total_time ?? 0) && km(summary.distance) === stats.total_distance &&
    km(summary.longest) === stats.longest_distance && Math.round(summary.elevation) === stats.total_elevation,
    'Annual summary differs from /stats')
  check(summary.routes === expected.length, 'Route count differs from /activities')

  async function testPages(filter, matches) {
    const pages = Math.max(1, Math.ceil(matches.length / pageSize))
    const routes = []
    for (let page = 1; page <= pages + 1; page++) {
      const result = await get('dashboard', { year, filter, page })
      const label = `${year} ${filter} page ${page}`
      const current = Math.min(page, pages)
      const offset = (current - 1) * pageSize
      check(result.page === current && result.pages === pages && result.offset === offset &&
        result.total === matches.length, label + ' incorrect pagination')
      check(isDeepStrictEqual(result.years, years) && isDeepStrictEqual(result.summary, summary),
        label + ' inconsistent annual summary')
      const slice = matches.slice(offset, offset + pageSize)
      check(result.routes.length === slice.length && result.routes.every((row, index) => {
        const ref = slice[index]
        if (filter !== 'all') return isDeepStrictEqual(row, ref)
        return row.id === ref.id && row.polyline === ref.summary_polyline && efforts.includes(row.effort)
      }), label + ' route order, geometry or effort mismatch')
      if (page <= pages) routes.push(...result.routes)
    }
    return routes
  }

  const all = await testPages('all', expected)
  await testPages('new', all.slice(0, 8))
  await testPages('easy', all.filter(row => row.effort === 'easy'))
  await testPages('long', all.filter(row => row.effort === 'long'))
  await testPages('tempo', all.filter(row => ['steady', 'tempo', 'hard'].includes(row.effort)))
  return all.length > pageSize
}

let emptyYear = 9998
while (years.includes(emptyYear)) emptyYear--
let sawMultiplePages = false
for (const year of new Set([years[0], years.at(-1), emptyYear])) {
  if (year !== undefined && await testYear(year)) sawMultiplePages = true
}
if (!sawMultiplePages) console.warn('No multi-page year in sample. Only single and empty pages tested.')
for (const query of [{ year: 999 }, { year: 10000 }, { year: 'abc' }, { year: 2025.5 },
  { page: 0 }, { page: -1 }, { page: 1.5 }, { page: 'abc' }, { page: 2 ** 53 }, { filter: 'hard' }]) {
  await get('dashboard', query, 400)
}
console.log('Dashboard checks passed for annual totals, routes, filters, pagination and invalid queries.')
