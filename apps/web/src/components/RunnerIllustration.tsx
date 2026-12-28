import Image from 'next/image'
import { useI18n } from '@/lib/i18n'

export function RunnerIllustration({ watermark = false }: { watermark?: boolean }) {
  const { t } = useI18n()
  return (
    <Image
      src="/assets/runners/sora.webp"
      alt={watermark ? '' : t('runner.sora')}
      width={709}
      height={648}
      loading={watermark ? 'lazy' : 'eager'}
      draggable={false}
      unoptimized
      className={watermark
        ? 'pointer-events-none absolute bottom-2 right-1 h-[40%] w-auto opacity-[0.13] dark:opacity-[0.16]'
        : 'pointer-events-none h-auto w-[clamp(5.25rem,29vw,12.5rem)] shrink-0 select-none'}
    />
  )
}
