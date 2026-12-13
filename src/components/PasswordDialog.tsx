import { useRef, useState } from 'react'
import { Modal } from './Modal'

type Props = {
  name: string
  // How many more protected files are waiting after this one.
  more: number
  // Resolves to false when the password was wrong. Otherwise the dialog goes away.
  onUnlock: (password: string) => Promise<boolean>
  onSkip: () => void
}

// Asks for the password of a protected PDF. Mounted only while one is waiting.
export function PasswordDialog({ name, more, onUnlock, onSkip }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [working, setWorking] = useState(false)
  const [wrong, setWrong] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (password === '' || working) return
    setWorking(true)
    setWrong(false)
    const opened = await onUnlock(password)
    // On success this dialog is already gone.
    if (!opened) {
      setWorking(false)
      setWrong(true)
      input.current?.select()
    }
  }

  return (
    <Modal
      open
      onClose={onSkip}
      busy={working}
      title="This PDF has a password"
      lede={`${name} is protected. Enter its password to open it here.`}
    >
      <form onSubmit={submit}>
        <label className="labelled">
          <span>Password</span>
          <input
            ref={input}
            className="field"
            type={show ? 'text' : 'password'}
            value={password}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            aria-invalid={wrong}
            aria-describedby="password-note"
            onChange={(e) => {
              setPassword(e.target.value)
              setWrong(false)
            }}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          Show the password
        </label>

        <p
          id="password-note"
          className={wrong ? 'field-note field-note--error' : 'field-note'}
          role={wrong ? 'alert' : undefined}
        >
          {wrong
            ? 'That password did not work. Check it and try again.'
            : 'The password is only used in this tab. The PDF you download will not be protected.'}
        </p>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onSkip} disabled={working}>
            {more > 0 ? `Skip this file (${more} more waiting)` : 'Skip this file'}
          </button>
          <button type="submit" className="btn btn--primary" disabled={password === '' || working}>
            {working ? 'Opening…' : 'Open'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
