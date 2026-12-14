import { useTranslation } from 'react-i18next'
import { AddFilesIcon, ArrangeIcon, SaveIcon } from './icons'
import './HowItWorks.css'

const STEPS = [
  { key: 'add', Icon: AddFilesIcon },
  { key: 'edit', Icon: ArrangeIcon },
  { key: 'save', Icon: SaveIcon },
]

export function HowItWorks() {
  const { t } = useTranslation()

  return (
    <section className="how" aria-labelledby="how-title">
      <p className="eyebrow">{t('how.eyebrow')}</p>
      <h2 id="how-title">{t('how.title')}</h2>
      <ol className="how-steps">
        {STEPS.map(({ key, Icon }) => (
          <li key={key} className="how-step">
            <span className="how-icon">
              <Icon />
            </span>
            <h3>{t(`how.${key}.title`)}</h3>
            <p>{t(`how.${key}.text`)}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
