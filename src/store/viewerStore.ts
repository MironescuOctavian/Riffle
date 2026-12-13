import { create } from 'zustand'

// Which page is open full size, if any. This is only what is on screen, so
// it stays out of the page store and out of undo.
type ViewerState = {
  pageId: string | null
  open: (pageId: string) => void
  close: () => void
}

export const useViewer = create<ViewerState>((set) => ({
  pageId: null,
  open: (pageId) => set({ pageId }),
  close: () => set({ pageId: null }),
}))
