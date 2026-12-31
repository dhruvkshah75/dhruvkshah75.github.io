import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as content from './content.ts'

const strip = (s: string) => s.replace(/\*\*|^[#>-]+ /gm, '').replace(/\s+/g, ' ')
const source = strip(readFileSync(new URL('../../CONTENTS.md', import.meta.url), 'utf8'))

function* strings(value: unknown, path = ''): Generator<[string, string]> {
  if (typeof value === 'string') yield [path, value]
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* strings(v, `${path}.${k}`)
}

test('every word on the site is in CONTENTS.md', () => {
  for (const [path, text] of strings(content)) {
    if (path.endsWith('.slug')) continue
    assert.ok(source.includes(text.replace('mailto:', '')), `${path}: "${text}" is not in CONTENTS.md`)
  }
})
