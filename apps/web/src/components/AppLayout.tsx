'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowPathIcon,
  Bars3Icon,
  ChartBarIcon,
  CircleStackIcon,
  HomeIcon,
  LanguageIcon,
  ListBulletIcon,
  MapIcon,
  MoonIcon,
  SparklesIcon,
  SunIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { useTheme } from 'next-themes'
import { Run2Logo } from '@/components/icons/Run2Logo'
import { useI18n } from '@/lib/i18n'

const navGroups = [
  {
    labelKey: 'nav.group.atlas',
    items: [
      { nameKey: 'nav.routeWall', href: '/dashboard', icon: HomeIcon },
      { nameKey: 'nav.routeGallery', href: '/routes', icon: MapIcon },
      { nameKey: 'nav.posters', href: '/posters', icon: SparklesIcon },
      { nameKey: 'nav.statsLab', href: '/stats', icon: ChartBarIcon },
    ],
  },
  {
    labelKey: 'nav.group.training',
    items: [
      { nameKey: 'nav.runs', href: '/activities', icon: ListBulletIcon },
      { nameKey: 'nav.routeMap', href: '/map', icon: MapIcon },
    ],
  },
  {
    labelKey: 'nav.group.sync',
    items: [
      { nameKey: 'nav.sync', href: '/sync', icon: ArrowPathIcon },
      { nameKey: 'nav.syncSources', href: '/data-sources', icon: CircleStackIcon },
    ],
  },
]

const pageCopy: Record<string, { titleKey: string; subtitleKey: string }> = {
  '/dashboard': { titleKey: 'page.dashboard.title', subtitleKey: 'page.dashboard.subtitle' },
  '/routes': { titleKey: 'page.routes.title', subtitleKey: 'page.routes.subtitle' },
  '/posters': { titleKey: 'page.posters.title', subtitleKey: 'page.posters.subtitle' },
  '/activities': { titleKey: 'page.activities.title', subtitleKey: 'page.activities.subtitle' },
  '/stats': { titleKey: 'page.stats.title', subtitleKey: 'page.stats.subtitle' },
  '/map': { titleKey: 'page.map.title', subtitleKey: 'page.map.subtitle' },
  '/sync': { titleKey: 'page.sync.title', subtitleKey: 'page.sync.subtitle' },
  '/data-sources': { titleKey: 'page.sources.title', subtitleKey: 'page.sources.subtitle' },
  '/sync-status': { titleKey: 'page.syncStatus.title', subtitleKey: 'page.syncStatus.subtitle' },
}

function classNames(...classes: string[]) {
  return classes.filter(Boolean).join(' ')
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const { t } = useI18n()

  return (
    <button
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      className="action-ghost"
      aria-label={t('theme.toggle')}
      title={t('theme.toggle')}
    >
      <SunIcon className="h-5 w-5 dark:hidden" />
      <MoonIcon className="hidden h-5 w-5 dark:block" />
    </button>
  )
}

function LanguageToggle() {
  const { cycleLocale, localeLabel, locale, t } = useI18n()

  return (
    <button
      onClick={cycleLocale}
      className="action-ghost gap-1.5 min-[375px]:min-w-16"
      aria-label={t('language.toggle')}
      aria-describedby="current-locale"
      title={t('language.current', { language: localeLabel })}
    >
      <LanguageIcon className="h-5 w-5" />
      <span className="hidden text-xs font-semibold uppercase min-[375px]:inline">{locale}</span>
      <span id="current-locale" className="sr-only">{t('language.current', { language: localeLabel })}</span>
    </button>
  )
}

function isCurrentRoute(pathname: string, href: string) {
  return pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`))
}

function SidebarContent({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  const { t } = useI18n()

  return (
    <aside className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 px-4 pb-5 pt-4">
        <button onClick={onNavigate} className="action-ghost order-last shrink-0" aria-label={t('shell.closeSidebar')}>
          <XMarkIcon className="h-5 w-5" />
        </button>
        <Run2Logo onClick={onNavigate} />
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-3 pb-6" aria-label={t('shell.primaryNavigation')}>
        {navGroups.map((group) => (
          <div key={group.labelKey}>
            <div className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">{t(group.labelKey)}</div>
            <div className="mt-2 space-y-1">
              {group.items.map((item) => {
                const isActive = isCurrentRoute(pathname, item.href)
                return (
                  <Link
                    key={item.nameKey}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={isActive ? 'page' : undefined}
                    className={classNames(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--route-green)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sidebar-bg)]',
                      isActive
                        ? 'bg-[var(--selected-bg)] font-semibold text-[var(--route-green)]'
                        : 'font-medium text-[var(--text-muted)] hover:bg-[var(--bg-2)] hover:text-[var(--text-strong)]'
                    )}
                  >
                    <item.icon className="h-5 w-5 shrink-0" />
                    {t(item.nameKey)}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--line)] px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>{t('shell.system')}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--selected-bg)] px-2 py-1 font-medium text-[var(--route-green)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--route-green)]" />
            {t('shell.online')}
          </span>
        </div>
      </div>
    </aside>
  )
}

function DesktopNavigation({ pathname }: { pathname: string }) {
  const { t } = useI18n()

  return (
    <nav className="desktop-navigation hidden min-w-0 flex-1 items-center min-[1380px]:flex" aria-label={t('shell.primaryNavigation')}>
      {navGroups.map((group) => (
        <div key={group.labelKey} className="flex items-center gap-1 border-l border-[var(--line)] px-3 first:border-l-0 last:pr-0">
          <span className="mr-1 hidden shrink-0 whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] min-[1560px]:block">
            {t(group.labelKey)}
          </span>
          {group.items.map((item) => {
            const isActive = isCurrentRoute(pathname, item.href)
            return (
              <Link
                key={item.nameKey}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={classNames(
                  'relative inline-flex h-11 items-center whitespace-nowrap rounded px-2.5 text-[13px] font-semibold transition-colors after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--route-green)] after:transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--route-green)]',
                  isActive
                    ? 'text-[var(--text-strong)]'
                    : 'text-[var(--text-muted)] after:scale-x-0 hover:text-[var(--text-strong)]'
                )}
              >
                {t(item.nameKey)}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const sidebar = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  const { t } = useI18n()
  const page = pageCopy[pathname] ?? (pathname.startsWith('/activities/')
    ? { titleKey: 'activityDetail.activity', subtitleKey: 'page.activities.subtitle' }
    : { titleKey: 'page.default.title', subtitleKey: 'page.default.subtitle' })

  useEffect(() => {
    const dialog = sidebar.current
    const desktop = window.matchMedia('(min-width: 1380px)')
    const closeDrawer = () => dialog?.close()
    desktop.addEventListener('change', closeDrawer)
    return () => {
      desktop.removeEventListener('change', closeDrawer)
      closeDrawer()
    }
  }, [pathname])

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">{t('shell.skipToContent')}</a>
      <dialog
        ref={sidebar}
        id="mobile-navigation"
        className="nav-drawer"
        aria-label={t('shell.primaryNavigation')}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
      >
        <SidebarContent pathname={pathname} onNavigate={() => sidebar.current?.close()} />
      </dialog>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--header-bg)]">
          <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center gap-1 px-2 min-[375px]:gap-2 min-[375px]:px-3 sm:h-[72px] sm:gap-4 sm:px-6 lg:px-8">
            <button
              onClick={() => sidebar.current?.showModal()}
              className="action-ghost min-[1380px]:hidden"
              aria-haspopup="dialog"
              aria-controls="mobile-navigation"
              aria-label={t('shell.openSidebar')}
            >
              <Bars3Icon className="h-6 w-6" />
            </button>

            <Run2Logo compact showTagline={false} className="min-h-11 min-w-11 shrink-0 justify-center sm:hidden" />
            <Run2Logo showTagline={false} className="hidden min-h-11 shrink-0 sm:flex" />

            <DesktopNavigation pathname={pathname} />

            <div className="min-w-0 flex-1 sm:border-l sm:border-[var(--line)] sm:pl-4 min-[1380px]:hidden">
              <div className="text-balance text-[13px] font-semibold leading-tight text-[var(--text-strong)] sm:text-sm">{t(page.titleKey)}</div>
              <div className="mt-0.5 hidden truncate text-xs text-[var(--text-muted)] md:block">{t(page.subtitleKey)}</div>
            </div>

            <div className="hidden shrink-0 items-center gap-2 lg:flex">
              <Link href="/sync" className="action-secondary h-10">{t('shell.quickSync')}</Link>
              <Link href="/map" className="action-primary h-10">{t('shell.quickMap')}</Link>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <LanguageToggle />
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main id="main-content" className="min-w-0 flex-1" tabIndex={-1}>
          <div className="mx-auto w-full max-w-[1600px] px-4 pb-8 pt-5 sm:px-6 lg:px-8">{children}</div>
        </main>
      </div>
    </div>
  )
}
