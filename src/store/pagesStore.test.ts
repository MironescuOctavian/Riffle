import { beforeEach, describe, expect, it } from 'vitest'
import { selectedInOrder, usePages } from './pagesStore'
import type { PageItem } from './types'

const page = (id: string, rotation: PageItem['rotation'] = 0): PageItem => ({
  id,
  sourceId: 's1',
  pageIndex: 0,
  rotation,
})

const ids = () => usePages.getState().pages.map((p) => p.id)

beforeEach(() => {
  usePages.setState({
    sources: {},
    pages: [page('a'), page('b'), page('c'), page('d')],
    selected: [],
    past: [],
    future: [],
  })
})

describe('movePage', () => {
  it('moves a page forward and backward', () => {
    usePages.getState().movePage(0, 2)
    expect(ids()).toEqual(['b', 'c', 'a', 'd'])

    usePages.getState().movePage(3, 0)
    expect(ids()).toEqual(['d', 'b', 'c', 'a'])
  })

  it('does not add history when nothing moved', () => {
    usePages.getState().movePage(1, 1)
    expect(usePages.getState().past).toHaveLength(0)
  })
})

describe('rotate', () => {
  it('wraps around in both directions', () => {
    usePages.getState().rotate(['a'], -90)
    expect(usePages.getState().pages[0].rotation).toBe(270)

    usePages.getState().rotate(['a'], 90)
    expect(usePages.getState().pages[0].rotation).toBe(0)
  })

  it('only touches the pages it is given', () => {
    usePages.getState().rotate(['b', 'c'], 90)
    expect(usePages.getState().pages.map((p) => p.rotation)).toEqual([0, 90, 90, 0])
  })
})

describe('remove', () => {
  it('drops removed pages from the selection', () => {
    usePages.setState({ selected: ['a', 'b'] })
    usePages.getState().remove(['b'])
    expect(ids()).toEqual(['a', 'c', 'd'])
    expect(usePages.getState().selected).toEqual(['a'])
  })
})

describe('addLoaded', () => {
  it('appends by default and inserts at an index when given one', () => {
    usePages.getState().addLoaded([], [page('x')])
    expect(ids()).toEqual(['a', 'b', 'c', 'd', 'x'])

    usePages.getState().addLoaded([], [page('y'), page('z')], 1)
    expect(ids()).toEqual(['a', 'y', 'z', 'b', 'c', 'd', 'x'])
  })

  it('clamps an index that is out of range', () => {
    usePages.getState().addLoaded([], [page('x')], 99)
    usePages.getState().addLoaded([], [page('w')], -5)
    expect(ids()).toEqual(['w', 'a', 'b', 'c', 'd', 'x'])
  })
})

describe('duplicate', () => {
  it('puts a copy after each page and selects the copies', () => {
    usePages.getState().duplicate(['a', 'c'])
    const { pages, selected } = usePages.getState()

    expect(pages).toHaveLength(6)
    expect(pages.map((p) => p.pageIndex)).toEqual([0, 0, 0, 0, 0, 0])
    expect(pages[0].id).toBe('a')
    expect(pages[2].id).toBe('b')
    expect(pages[3].id).toBe('c')
    expect(selected).toEqual([pages[1].id, pages[4].id])
    expect(new Set(pages.map((p) => p.id)).size).toBe(6)
  })

  it('keeps the rotation of the original', () => {
    usePages.setState({ pages: [page('a', 90)] })
    usePages.getState().duplicate(['a'])
    expect(usePages.getState().pages.map((p) => p.rotation)).toEqual([90, 90])
  })

  it('does nothing, and adds no history, for unknown ids', () => {
    usePages.getState().duplicate(['nope'])
    expect(ids()).toEqual(['a', 'b', 'c', 'd'])
    expect(usePages.getState().past).toHaveLength(0)
  })
})

describe('reverse', () => {
  it('reverses the whole document when nothing meaningful is selected', () => {
    usePages.getState().reverse([])
    expect(ids()).toEqual(['d', 'c', 'b', 'a'])

    usePages.getState().reverse(['d'])
    expect(ids()).toEqual(['a', 'b', 'c', 'd'])
  })

  it('reverses only the selected pages, leaving the others in place', () => {
    usePages.getState().reverse(['a', 'c', 'd'])
    expect(ids()).toEqual(['d', 'b', 'c', 'a'])
  })

  it('can be undone', () => {
    usePages.getState().reverse([])
    usePages.getState().undo()
    expect(ids()).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('selection helpers', () => {
  it('selects odd and even positions as counted in the grid', () => {
    usePages.getState().selectParity('odd')
    expect(usePages.getState().selected).toEqual(['a', 'c'])

    usePages.getState().selectParity('even')
    expect(usePages.getState().selected).toEqual(['b', 'd'])
  })

  it('inverts the selection', () => {
    usePages.setState({ selected: ['a', 'd'] })
    usePages.getState().invertSelection()
    expect(usePages.getState().selected).toEqual(['b', 'c'])
  })

  it('lists the selection in grid order, whatever order it was clicked in', () => {
    const { pages } = usePages.getState()
    expect(selectedInOrder(pages, ['c', 'a']).map((p) => p.id)).toEqual(['a', 'c'])
  })
})

describe('history', () => {
  it('undoes and redoes a sequence of edits', () => {
    const s = usePages.getState()
    s.remove(['a'])
    s.movePage(0, 2)
    expect(ids()).toEqual(['c', 'd', 'b'])

    usePages.getState().undo()
    expect(ids()).toEqual(['b', 'c', 'd'])
    usePages.getState().undo()
    expect(ids()).toEqual(['a', 'b', 'c', 'd'])

    usePages.getState().redo()
    expect(ids()).toEqual(['b', 'c', 'd'])
  })

  it('discards the redo stack after a new edit', () => {
    usePages.getState().remove(['a'])
    usePages.getState().undo()
    usePages.getState().remove(['d'])
    expect(usePages.getState().future).toHaveLength(0)
  })

  it('does nothing when there is nothing to undo', () => {
    usePages.getState().undo()
    expect(ids()).toEqual(['a', 'b', 'c', 'd'])
  })
})
