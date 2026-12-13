import { create } from 'zustand'
import type { PageItem, Rotation, Source } from './types'

const HISTORY_LIMIT = 100

type PagesState = {
  sources: Record<string, Source>
  pages: PageItem[]
  selected: string[]
  // Snapshots of `pages`. Pages are small plain objects, so storing whole
  // arrays is cheaper than describing each edit as a reversible command.
  past: PageItem[][]
  future: PageItem[][]

  addLoaded: (sources: Source[], pages: PageItem[]) => void
  movePage: (fromIndex: number, toIndex: number) => void
  rotate: (ids: string[], by: 90 | -90) => void
  remove: (ids: string[]) => void

  toggleSelected: (id: string) => void
  selectAll: () => void
  clearSelection: () => void

  undo: () => void
  redo: () => void
}

const turn = (current: Rotation, by: 90 | -90) =>
  (((current + by) % 360) + 360) % 360 as Rotation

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

    addLoaded: (sources, pages) =>
      set((state) => ({
        sources: {
          ...state.sources,
          ...Object.fromEntries(sources.map((s) => [s.id, s])),
        },
        ...commit(state, [...state.pages, ...pages]),
      })),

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

    remove: (ids) =>
      set((state) => {
        if (ids.length === 0) return state
        const target = new Set(ids)
        return commit(
          state,
          state.pages.filter((p) => !target.has(p.id)),
        )
      }),

    toggleSelected: (id) =>
      set((state) => ({
        selected: state.selected.includes(id)
          ? state.selected.filter((s) => s !== id)
          : [...state.selected, id],
      })),

    selectAll: () => set((state) => ({ selected: state.pages.map((p) => p.id) })),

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
