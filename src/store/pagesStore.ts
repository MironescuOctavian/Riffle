import { create } from 'zustand'
import type { PageItem, Source } from './types'

type PagesState = {
  sources: Record<string, Source>
  pages: PageItem[]
  addLoaded: (sources: Source[], pages: PageItem[]) => void
  movePage: (fromIndex: number, toIndex: number) => void
}

export const usePages = create<PagesState>((set) => ({
  sources: {},
  pages: [],

  addLoaded: (sources, pages) =>
    set((state) => ({
      sources: {
        ...state.sources,
        ...Object.fromEntries(sources.map((s) => [s.id, s])),
      },
      pages: [...state.pages, ...pages],
    })),

  movePage: (fromIndex, toIndex) =>
    set((state) => {
      if (fromIndex === toIndex) return state
      const pages = state.pages.slice()
      const [moved] = pages.splice(fromIndex, 1)
      pages.splice(toIndex, 0, moved)
      return { pages }
    }),
}))
