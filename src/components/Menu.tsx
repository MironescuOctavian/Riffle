import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronIcon } from './icons'
import './Menu.css'

type Props = {
  label: string
  children: ReactNode
}

// A button that opens a short list of actions. Built on <details>, so it
// works without any state of its own. It closes when you pick something,
// click elsewhere or press Escape.
export function Menu({ label, children }: Props) {
  const details = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const el = details.current
    if (!el) return

    const onPointerDown = (e: PointerEvent) => {
      if (el.open && !el.contains(e.target as Node)) el.open = false
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !el.open) return
      // Escape also clears the page selection. Closing a menu should not.
      e.stopPropagation()
      el.open = false
      el.querySelector('summary')?.focus()
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])

  return (
    <details ref={details} className="menu">
      <summary className="btn">
        {label}
        <ChevronIcon />
      </summary>
      <div
        className="menu-panel"
        onClick={(e) => {
          const target = e.target as HTMLElement
          if (target.closest('button:not(:disabled)') && details.current) {
            details.current.open = false
          }
        }}
      >
        {children}
      </div>
    </details>
  )
}

export function MenuItem(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className="menu-item" />
}

export function MenuDivider() {
  return <hr className="menu-divider" />
}
