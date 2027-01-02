import assert from 'node:assert/strict'
import { test } from 'node:test'
import { html } from '../site/page.ts'
import { letters } from '../site/letters.ts'
import { about, person, projects } from './content.ts'
import { INKS } from './inks.ts'

const all = (pattern: RegExp, text = html) => [...text.matchAll(pattern)].map((m) => m[1])
/** The part of the page that belongs to one id. */
const page = (id: string) => html.split(/(?=<section )/).find((part) => part.includes(` id="${id}"`)) ?? ''

test('every link inside the page leads somewhere', () => {
  const ids = all(/ id="([^"]+)"/g)
  assert.equal(new Set(ids).size, ids.length, 'an id is used twice')
  for (const to of all(/href="#([^"]+)"/g)) assert.ok(ids.includes(to), `nothing has the id ${to}`)
})

test('the pages come in the order in which one reads them', () => {
  assert.deepEqual(all(/<section [^>]*id="([^"]+)"/g), ['home', 'about', 'projects', ...projects.map((p) => p.slug), 'experience', 'contact'])
  assert.ok(html.indexOf('<footer') > html.indexOf('id="contact"'), 'the footer is below the last page')
})

test('every project has a page with its text, its links and a described drawing, and a place on the plate', () => {
  assert.equal(projects.length, 7)
  const plate = page('projects')
  for (const p of projects) {
    const own = page(p.slug)
    assert.ok(own.includes(`>${p.summary}<`), `${p.name} has no summary`)
    for (const q of p.points) assert.ok(own.includes(q.title) && own.includes(q.text), `${p.name} misses "${q.title}"`)
    for (const l of p.links) assert.ok(own.includes(`href="${l.href}"`), `${p.name} misses ${l.href}`)
    assert.match(own, /role="img" aria-label="[^"]{30,}"/, `the drawing of ${p.name} is not described`)
    assert.ok(plate.includes(`href="#${p.slug}"`) && plate.includes(`data-of="${p.slug}"`), `${p.name} is not on the plate`)
  }
})

test('every entry of the tech stack has its logo', () => {
  for (const { items } of about.stack) for (const item of items) assert.match(html, new RegExp(`<path d="[^"]+"/></svg>${item.replace(/[+.]/g, '\\$&')}</li>`), `${item} has none`)
})

test('there is one main heading, and none is skipped', () => {
  const levels = all(/<h([1-6])/g).map(Number)
  assert.equal(levels.filter((l) => l === 1).length, 1)
  levels.reduce((before, l) => { assert.ok(l <= before + 1, `h${l} follows h${before}`); return l })
})

test('the doors of the first page know every letter of the name', () => {
  for (const c of person.name.replace(' ', '')) assert.ok(letters[c], `there is no outline for ${c}, run scripts/letters.py`)
})

test('every page has an ink that can be read on the paper', () => {
  const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  for (const id of all(/<section [^>]*id="([^"]+)"/g)) {
    const ink = INKS[id as keyof typeof INKS]
    assert.ok(ink, `${id} has no ink`)
    const contrast = (light('#fafbfc') + 0.05) / (light(ink) + 0.05)
    assert.ok(contrast >= 5.5, `${id}: ${contrast.toFixed(1)}`)
  }
})
