import { create } from 'zustand'
import type { Crop, Mark, PageItem, Rotation, Source } from './types'

const HISTORY_LIMIT = 100

type PagesState = {
  sources: Record<string, Source>
  pages: PageItem[]
  selected: string[]
  // Snapshots of `pages`. Pages are small plain objects, so storing whole
  // arrays is cheaper than describing each edit as a reversible command.
  past: PageItem[][]
  future: PageItem[][]

  /** Adds pages, at the end unless an index is given. */
  addLoaded: (sources: Source[], pages: PageItem[], at?: number) => void
  /** Swaps in new bytes for a file whose pages stay the same, such as after OCR. Not an undo step. */
  replaceSourceBytes: (id: string, bytes: Uint8Array) => void
  movePage: (fromIndex: number, toIndex: number) => void
  rotate: (ids: string[], by: 90 | -90) => void
  /** Sets the crop of the given pages, or clears it when none is given. */
  setCrop: (ids: string[], crop: Crop | undefined) => void
  /** Replaces the marks drawn on one page. An empty list clears them. */
  setMarks: (id: string, marks: Mark[]) => void
  remove: (ids: string[]) => void
  /** Puts a copy right after each given page and selects the copies. */
  duplicate: (ids: string[]) => void
  /**
   * Reverses the given pages among the places they occupy. With fewer than
   * two pages given, reverses the whole document.
   */
  reverse: (ids: string[]) => void

  toggleSelected: (id: string) => void
  /** Makes exactly these pages the selection. */
  select: (ids: string[]) => void
  selectAll: () => void
  selectParity: (parity: 'odd' | 'even') => void
  invertSelection: () => void
  clearSelection: () => void

  undo: () => void
  redo: () => void
}

const turn = (current: Rotation, by: 90 | -90) =>
  (((current + by) % 360) + 360) % 360 as Rotation

function sameCrop(a: Crop | undefined, b: Crop | undefined) {
  if (!a || !b) return a === b
  return a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom
}

/** The selected pages, in the order they appear in the grid. */
export function selectedInOrder(pages: PageItem[], selected: string[]): PageItem[] {
  const chosen = new Set(selected)
  return pages.filter((p) => chosen.has(p.id))
}

export const usePages = create<PagesState>((set) => {
  // Every edit to the page list goes through here so it lands in history.
  const commit = (state: PagesState, pages: PageItem[]) => {
    const ids = new Set(pages.map((p) => p.id))
    return {
      pages,
      selected: state.selected.filter((id) => ids.has(id)),
      past: [...state.past, state.pages].slice(-HISTORY_LIMIT),
      future: [],
    }
  }

  return {
    sources: {},
    pages: [],
    selected: [],
    past: [],
    future: [],

    addLoaded: (sources, pages, at) =>
      set((state) => {
        const next = state.pages.slice()
        const index = Math.min(Math.max(at ?? next.length, 0), next.length)
        next.splice(index, 0, ...pages)
        return {
          sources: {
            ...state.sources,
            ...Object.fromEntries(sources.map((s) => [s.id, s])),
          },
          ...commit(state, next),
        }
      }),

    replaceSourceBytes: (id, bytes) =>
      set((state) =>
        state.sources[id] ? { sources: { ...state.sources, [id]: { ...state.sources[id], bytes } } } : state,
      ),

    movePage: (fromIndex, toIndex) =>
      set((state) => {
        if (fromIndex === toIndex) return state
        const pages = state.pages.slice()
        const [moved] = pages.splice(fromIndex, 1)
        pages.splice(toIndex, 0, moved)
        return commit(state, pages)
      }),

    rotate: (ids, by) =>
      set((state) => {
        if (ids.length === 0) return state
        const target = new Set(ids)
        return commit(
          state,
          state.pages.map((p) =>
            target.has(p.id) ? { ...p, rotation: turn(p.rotation, by) } : p,
          ),
        )
      }),

    setCrop: (ids, crop) =>
      set((state) => {
        const target = new Set(ids)
        const changed = state.pages.some((p) => target.has(p.id) && !sameCrop(p.crop, crop))
        if (!changed) return state
        return commit(
          state,
          state.pages.map((p) => {
            if (!target.has(p.id)) return p
            const { crop: _old, ...rest } = p
            return crop ? { ...rest, crop } : rest
          }),
        )
      }),

    setMarks: (id, marks) =>
      set((state) => {
        const current = state.pages.find((p) => p.id === id)
        if (!current || (current.marks ?? []) === marks) return state
        return commit(
          state,
          state.pages.map((p) => {
            if (p.id !== id) return p
            const { marks: _old, ...rest } = p
            return marks.length > 0 ? { ...rest, marks } : rest
          }),
        )
      }),

    remove: (ids) =>
      set((state) => {
        if (ids.length === 0) return state
        const target = new Set(ids)
        return commit(
          state,
          state.pages.filter((p) => !target.has(p.id)),
        )
      }),

    duplicate: (ids) =>
      set((state) => {
        const target = new Set(ids)
        const copies: string[] = []
        const pages = state.pages.flatMap((p) => {
          if (!target.has(p.id)) return [p]
          const copy = { ...p, id: crypto.randomUUID() }
          copies.push(copy.id)
          return [p, copy]
        })
        if (copies.length === 0) return state
        return { ...commit(state, pages), selected: copies }
      }),

    reverse: (ids) =>
      set((state) => {
        const target = new Set(ids)
        const chosen = state.pages.flatMap((p, i) => (target.has(p.id) ? [i] : []))
        const slots = chosen.length >= 2 ? chosen : state.pages.map((_, i) => i)
        if (slots.length < 2) return state

        const reversed = slots.map((i) => state.pages[i]).reverse()
        const pages = state.pages.slice()
        slots.forEach((slot, k) => {
          pages[slot] = reversed[k]
        })
        return commit(state, pages)
      }),

    toggleSelected: (id) =>
      set((state) => ({
        selected: state.selected.includes(id)
          ? state.selected.filter((s) => s !== id)
          : [...state.selected, id],
      })),

    select: (ids) => set({ selected: ids }),

    selectAll: () => set((state) => ({ selected: state.pages.map((p) => p.id) })),

    // Parity counts positions as shown in the grid, starting at page 1.
    selectParity: (parity) =>
      set((state) => ({
        selected: state.pages
          .filter((_, i) => (parity === 'odd' ? i % 2 === 0 : i % 2 === 1))
          .map((p) => p.id),
      })),

    invertSelection: () =>
      set((state) => {
        const chosen = new Set(state.selected)
        return { selected: state.pages.filter((p) => !chosen.has(p.id)).map((p) => p.id) }
      }),

    clearSelection: () => set({ selected: [] }),

    undo: () =>
      set((state) => {
        const previous = state.past.at(-1)
        if (!previous) return state
        const ids = new Set(previous.map((p) => p.id))
        return {
          pages: previous,
          selected: state.selected.filter((id) => ids.has(id)),
          past: state.past.slice(0, -1),
          future: [state.pages, ...state.future],
        }
      }),

    redo: () =>
      set((state) => {
        const next = state.future[0]
        if (!next) return state
        const ids = new Set(next.map((p) => p.id))
        return {
          pages: next,
          selected: state.selected.filter((id) => ids.has(id)),
          past: [...state.past, state.pages],
          future: state.future.slice(1),
        }
      }),
  }
})
