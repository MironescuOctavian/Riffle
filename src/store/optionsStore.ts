import { create } from 'zustand'
import { DEFAULT_OPTIONS, type ExportOptions } from '../lib/stamp'

/*
 * Page numbers, the watermark and the document properties are settings, not
 * edits to the page list: they apply to whatever is exported (download,
 * extract and split) and stay on until switched off, so they are kept apart
 * from the page store and are not part of undo.
 */
type OptionsState = {
  options: ExportOptions
  setOptions: (options: ExportOptions) => void
  reset: () => void
}

export const useOptions = create<OptionsState>((set) => ({
  options: DEFAULT_OPTIONS,
  setOptions: (options) => set({ options }),
  reset: () => set({ options: DEFAULT_OPTIONS }),
}))
