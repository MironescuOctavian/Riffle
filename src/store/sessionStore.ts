import { create } from 'zustand'
import type { Summary } from '../lib/sessionDb'

const KEY = 'riffle:autosave'

function readEnabled() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

// Where the last session stands:
// - checking: still looking for one saved by an earlier visit
// - waiting: there is one, and it must not be overwritten before the person
//   has chosen to bring it back or throw it away
// - ready: nothing to protect, so changes can be saved
type Status = 'checking' | 'waiting' | 'ready'

type SessionState = {
  enabled: boolean
  status: Status
  saved: Summary | null
  // Set when writing to the browser's storage failed, for example when it is full.
  failed: boolean

  setEnabled: (enabled: boolean) => void
  found: (summary: Summary | null) => void
  settle: () => void
  setFailed: (failed: boolean) => void
}

export const useSession = create<SessionState>((set) => ({
  enabled: readEnabled(),
  status: 'checking',
  saved: null,
  failed: false,

  setEnabled: (enabled) => {
    try {
      localStorage.setItem(KEY, enabled ? 'on' : 'off')
    } catch {
      // Not remembered, but it still applies until the tab closes.
    }
    set({ enabled, failed: false })
  },
  found: (summary) => set({ saved: summary, status: summary ? 'waiting' : 'ready' }),
  settle: () => set({ saved: null, status: 'ready' }),
  setFailed: (failed) => set({ failed }),
}))
