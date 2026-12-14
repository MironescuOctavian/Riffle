import { useTranslation } from 'react-i18next'
import './Shortcuts.css'

// Ctrl on most machines, Cmd on a Mac (the app answers to both).
const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: [MOD, 'Z'], label: 'undo' },
  { keys: [MOD, 'Y'], label: 'redo' },
  { keys: [MOD, 'F'], label: 'find' },
  { keys: [MOD, 'A'], label: 'selectAll' },
  { keys: ['Del'], label: 'remove' },
  { keys: ['Esc'], label: 'clear' },
  { keys: ['Space', '←', '→'], label: 'move' },
]

export function Shortcuts() {
  const { t } = useTranslation()

  return (
    <section className="shortcuts" aria-labelledby="shortcuts-title">
      <p className="eyebrow">{t('shortcuts.eyebrow')}</p>
      <h2 id="shortcuts-title">{t('shortcuts.title')}</h2>
      <ul className="shortcut-list">
        {SHORTCUTS.map(({ keys, label }) => (
          <li key={label} className="shortcut">
            <span className="shortcut-keys">
              {keys.map((key) => (
                <kbd key={key} className="mono">
                  {key}
                </kbd>
              ))}
            </span>
            <span>{t(`shortcuts.${label}`)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
