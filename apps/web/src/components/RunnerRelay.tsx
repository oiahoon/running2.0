'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { PauseIcon, PlayIcon } from '@heroicons/react/24/solid'
import { useI18n } from '@/lib/i18n'
import { runner } from '@/lib/runnerMuses'
import { animateRunner } from './runnerMotion'
import styles from './RunnerRelay.module.css'

export function RunnerRelay() {
  const { t } = useI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const motion = useRef<ReturnType<typeof animateRunner>>(undefined)
  const [ready, setReady] = useState(false)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (!canvas.current) return
    const player = animateRunner(canvas.current, () => setReady(true))
    motion.current = player
    return () => player?.dispose()
  }, [])

  useEffect(() => {
    motion.current?.pause(paused)
  }, [paused])

  const Icon = paused ? PlayIcon : PauseIcon
  const label = t(paused ? 'runner.resume' : 'runner.pause')
  return (
    <div className={styles.runner} data-ready={ready}>
      <Image className={styles.still} unoptimized src={runner.run} alt={t('runner.sora')}
        width={720} height={960} loading="eager" draggable={false} />
      <canvas ref={canvas} width={300} height={400} role="img" aria-label={t('runner.sora')} />
      {ready && (
        <button type="button" title={label} aria-label={label} className={styles.playback}
          data-paused={paused} onClick={() => setPaused(value => !value)}>
          <Icon className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
