'use client'

import Image from 'next/image'
import { type SyntheticEvent, useRef, useState } from 'react'
import { ArrowPathIcon, HandRaisedIcon } from '@heroicons/react/24/outline'
import { useI18n } from '@/lib/i18n'
import { runnerImage, runners, type Runner } from '@/lib/runnerMuses'
import styles from './RunnerRelay.module.css'

export function RunnerRelay({ start = 'sora' }: { start?: Runner }) {
  const { t } = useI18n()
  const [runner, setRunner] = useState(start)
  const [pose, setPose] = useState<'run' | 'cheer' | 'reply'>('run')
  const remaining = useRef<Runner[]>([])
  const running = pose === 'run'
  const action = t(running ? 'runner.cheer' : 'runner.next', { name: t(`runner.${runner}`) })

  function interact() {
    if (running) {
      setPose(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'cheer' : 'reply')
      return
    }
    // The first leg is stable during hydration. Draw without replacement
    // until every runner has had a turn before starting another relay.
    if (!remaining.current.length) {
      remaining.current = runners.filter((candidate) => candidate !== runner)
    }
    const index = Math.floor(Math.random() * remaining.current.length)
    const [next] = remaining.current.splice(index, 1)
    setRunner(next)
    setPose('run')
  }

  const Icon = running ? HandRaisedIcon : ArrowPathIcon
  return (
    <button className={styles.runner} type="button" title={action} aria-label={action} onClick={interact}>
      <span key={runner + pose} className={running ? styles.stride : styles.cheer}>
        <Image unoptimized src={runnerImage(runner, running ? 'run' : 'cheer')} alt=""
          width={480} height={640} loading="eager" draggable={false} />
        {pose === 'reply' && (
          <Image unoptimized src={runnerImage(runner, 'reply')} alt="" width={480} height={640} loading="eager"
            draggable={false} onLoad={(event: SyntheticEvent<HTMLImageElement>) => { event.currentTarget.dataset.ready = 'true' }} />
        )}
      </span>
      <span className={styles.badge} aria-hidden="true"><Icon className="h-4 w-4" /></span>
      <span className="sr-only" aria-live="polite">{action}</span>
    </button>
  )
}
