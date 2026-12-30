import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const bundle = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  format: 'iife',
  write: false,
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"development"' },
  jsx: 'automatic',
})
const post = {
  id: 'make-76b90000-1234-4444-8888-ef9f00003456',
  name: 'Navy 23',
  maker: 'Collector 42',
  category: 'Sports',
  description: 'A navy blue base with white lettering',
  holder: 'Top loader',
  createdAt: Date.now(),
  mine: false,
}
const dom = new JSDOM('<div id="root"></div>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
  runScripts: 'dangerously',
})
const { window } = dom
const { document } = window
window.fetch = async () => Response.json([post])
window.matchMedia = () => ({ matches: true })
window.HTMLElement.prototype.scrollIntoView = () => {}
window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
window.HTMLDialogElement.prototype.close = function () { this.open = false }
const one = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
const count = () => all('main .tile').length
async function click(selector, text) {
  const button = text ? all(selector).find(b => b.textContent.trim() === text) : one(selector)
  assert(button, `Expected ${selector} ${text || ''}`)
  button.click()
  await wait(45)
}
try {
  window.eval(bundle.outputFiles[0].text)
  await wait(100)
  await click('header [aria-label="Switch to light mode"]')
  assert.equal(document.documentElement.dataset.theme, 'light')
  assert.equal(JSON.parse(window.localStorage.getItem('showchasr:theme')), 'light')
  assert.equal(one('.jumpBar a').hash, '#featured')
  assert.equal(one('#featured p').textContent, 'Coming soon')
  assert.equal(all('#featured .tile, #featured .filters').length, 0)
  assert.equal(all('header [data-tab=stands]').length, 2)
  await click('#featured a', 'Browse all stands')
  assert.equal(one('.tabs [aria-current]').hash, '#stands')
  assert.equal(one('#featured'), null)
  assert.equal(count(), 11)
  await click('.filters button', 'Featured')
  assert.equal(count(), 5)
  await click('.filters button', 'Shop')
  assert.equal(count(), 5)
  await click('.filters button', 'Community')
  assert.equal(count(), 1)
  assert.match(one('.tile img').src, /\/photo\?thumb=1$/)
  await click('.tile .product')
  assert.equal(one('dialog h2').textContent, post.name)
  assert.match(one('dialog p').textContent, /Collector 42/)
  await click('dialog .addStand')
  const quote = new URL(one('.emailRequest').href).searchParams.get('body')
  assert(quote.includes(post.name) && quote.includes('#stands/' + post.id))
  await click('.dismiss')
  await click('.galleryActions button', 'Make your own')
  assert(one('dialog form'))
  await click('.postLink')
  assert(one('input[type=file]'))
  assert(one('.consent input').required)
  assert(one('.publishForm .btn').disabled)
  await click('.dismiss')
  await click('.tabs [data-tab=shop]')
  assert.equal(all('#shop .tile').length, 5)
  const classic = one('#shop .tile .studio img')
  assert.equal(new URL(classic.src).pathname, '/stands/classic.webp')
  window.location.hash = '#stands/classic'
  await wait(100)
  assert.equal(one('dialog h2').textContent, 'Classic Stand')
  assert.equal(one('dialog .studio img').src, classic.src)
  await click('.dismiss')
  assert.equal(window.location.hash, '#stands')
  await click('.tabs [data-tab=home]')
  assert.equal(one('#featured p').textContent, 'Coming soon')
  await click('header [aria-label="Switch to dark mode"]')
  assert.equal(document.documentElement.dataset.theme, 'dark')
  assert.equal(JSON.parse(window.localStorage.getItem('showchasr:theme')), 'dark')
  console.log('Passed: themes, page tabs, Featured, Shop, gallery filters, photo consent, quote links')
} finally {
  window.close()
}
