import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AnywhereIcon,
  ArrangeIcon,
  LayersIcon,
  MarkupIcon,
  PasswordIcon,
  RedactIcon,
  SearchIcon,
  ShrinkIcon,
  SignIcon,
} from './icons'
import { Shortcuts } from './Shortcuts'
import './Features.css'

const FEATURES: { key: string; Icon: ComponentType }[] = [
  { key: 'arrange', Icon: ArrangeIcon },
  { key: 'markup', Icon: MarkupIcon },
  { key: 'sign', Icon: SignIcon },
  { key: 'find', Icon: SearchIcon },
  { key: 'redact', Icon: RedactIcon },
  { key: 'combine', Icon: LayersIcon },
  { key: 'shrink', Icon: ShrinkIcon },
  { key: 'protect', Icon: PasswordIcon },
  { key: 'anywhere', Icon: AnywhereIcon },
]

const FACTS = ['noUpload', 'noAccount', 'offline', 'check']

export function Features() {
  const { t } = useTranslation()

  return (
    <>
      <section className="features" aria-labelledby="features-title">
        <p className="eyebrow">{t('features.eyebrow')}</p>
        <h2 id="features-title">{t('features.title')}</h2>
        <ul className="feature-grid">
          {FEATURES.map(({ key, Icon }) => (
            <li key={key} className="feature">
              <span className="feature-icon">
                <Icon />
              </span>
              <h3>{t(`features.${key}.title`)}</h3>
              <p>{t(`features.${key}.text`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <Shortcuts />

      <section className="privacy-band" aria-labelledby="privacy-title">
        <div className="privacy-band-inner">
          <div>
            <p className="eyebrow">{t('privacy.eyebrow')}</p>
            <h2 id="privacy-title">{t('privacy.title')}</h2>
          </div>
          <dl className="facts">
            {FACTS.map((fact) => (
              <div key={fact}>
                <dt>{t(`privacy.${fact}.term`)}</dt>
                <dd>{t(`privacy.${fact}.detail`)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  )
}
