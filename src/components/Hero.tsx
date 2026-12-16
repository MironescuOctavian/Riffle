import { Trans, useTranslation } from 'react-i18next'
import { Demo } from './Demo'
import { DropZone } from './DropZone'
import { ScanIcon, ShieldIcon, UserIcon } from './icons'
import './Hero.css'

type Props = {
  onFiles: (files: File[]) => void
  busy: boolean
  dragging: boolean
}

export function Hero({ onFiles, busy, dragging }: Props) {
  const { t } = useTranslation()

  return (
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow">{t('hero.eyebrow')}</p>
        <h1>
          <Trans i18nKey="hero.title" components={{ accent: <span className="hero-accent" /> }} />
        </h1>
        <p className="hero-lede">{t('hero.lede')}</p>

        <DropZone onFiles={onFiles} busy={busy} dragging={dragging} />
        <p className="hero-formats mono">{t('hero.formats')}</p>

        <ul className="hero-points">
          <li>
            <ShieldIcon />
            {t('hero.points.private')}
          </li>
          <li>
            <UserIcon />
            {t('hero.points.account')}
          </li>
          <li>
            <ScanIcon />
            {t('hero.points.scans')}
          </li>
        </ul>
      </div>

      <Demo />
    </section>
  )
}
