import { describe, expect, it } from 'vitest'
import { LANGUAGES } from './index'

type Tree = { [key: string]: string | Tree }

const modules = import.meta.glob<Tree>('./locales/*.json', { eager: true, import: 'default' })

const trees = Object.fromEntries(
  Object.entries(modules).map(([path, tree]) => [path.replace('./locales/', '').replace('.json', ''), tree]),
)

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out[path] = value
    else Object.assign(out, flatten(value, path))
  }
  return out
}

const tokens = (text: string) =>
  [...text.matchAll(/\{\{\s*\w+\s*\}\}|<\/?\w+>/g)].map((m) => m[0]).sort()

const english = flatten(trees.en)
const others = Object.keys(trees).filter((code) => code !== 'en')

describe('locales', () => {
  it('has a file for every listed language', () => {
    const codes = LANGUAGES.map((l) => l.code).sort()
    const have = Object.keys(trees).sort()
    expect(have).toEqual(codes)
  })

  for (const code of others) {
    describe(code, () => {
      const other = flatten(trees[code])

      it('has exactly the English keys', () => {
        expect(Object.keys(other).sort()).toEqual(Object.keys(english).sort())
      })

      it('keeps placeholders and tags', () => {
        for (const [key, text] of Object.entries(english)) {
          if (other[key] === undefined) continue
          expect(tokens(other[key]), key).toEqual(tokens(text))
        }
      })
    })
  }
})
