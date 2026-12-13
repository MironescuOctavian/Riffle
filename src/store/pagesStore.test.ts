import { beforeEach, describe, expect, it } from 'vitest'
import { usePages } from './pagesStore'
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
