import assert from 'node:assert/strict'
import { test } from 'node:test'
import { page as builder } from '../builder/page.ts'
import { page as robot } from '../robot/page.ts'
import { about, projects } from './content.ts'

const all = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((m) => m[1])

for (const [name, html] of [['The Builder', builder], ['The Robot', robot]] as const) {
  test(`${name}: every link inside the page leads somewhere`, () => {
    const ids = all(html, / id="([^"]+)"/g)
    assert.equal(new Set(ids).size, ids.length, 'an id is used twice')
    for (const to of all(html, /href="#([^"]+)"/g)) assert.ok(ids.includes(to), `nothing has the id ${to}`)
  })

  test(`${name}: every project is there, with its text, its links and a described drawing`, () => {
    assert.equal(projects.length, 7)
    for (const p of projects) {
      assert.ok(html.includes(`>${p.summary}<`), `${p.name} has no summary`)
      for (const q of p.points) assert.ok(html.includes(q.text), `${p.name} misses "${q.title}"`)
      for (const l of p.links) assert.ok(html.includes(`href="${l.href}"`), `${p.name} misses ${l.href}`)
      assert.match(html, new RegExp(`role="img" aria-label="[^"]{30,}" data-sketch="${p.slug}"`))
    }
  })

  test(`${name}: every entry of the tech stack has its logo`, () => {
    for (const { items } of about.stack) for (const item of items) assert.match(html, new RegExp(`<path d="[^"]+"/></svg>${item.replace(/[+.]/g, '\\$&')}</li>`), `${item} has none`)
  })

  test(`${name}: there is one main heading, and none is skipped`, () => {
    const levels = all(html, /<h([1-6])/g).map(Number)
    assert.equal(levels.filter((l) => l === 1).length, 1)
    levels.reduce((before, l) => { assert.ok(l <= before + 1, `h${l} follows h${before}`); return l })
  })
}
