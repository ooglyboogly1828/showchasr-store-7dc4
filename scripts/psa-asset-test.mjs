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

const dom = new JSDOM('<div id="root"></div>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
  runScripts: 'dangerously',
})
const { window } = dom
const { document } = window
window.fetch = async () => Response.json([])
window.matchMedia = () => ({ matches: true })
window.HTMLElement.prototype.scrollIntoView = () => {}
window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
window.HTMLDialogElement.prototype.close = function () { this.open = false }

const one = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
async function click(selector, text) {
  const button = text ? all(selector).find(b => b.textContent.trim() === text) : one(selector)
  assert(button, `Expected ${selector} ${text || ''}`)
  button.click()
  await wait(60)
}

try {
  window.eval(bundle.outputFiles[0].text)
  await wait(120)
  await click('.tabs [data-tab=shop]')
  assert.equal(all('#shop .tile').length, 5)

  const psa = one('#shop .tile img[src*="psa.webp"]')
  assert(psa, 'no psa image in the shop grid')
  console.log('shop tile src:', psa.getAttribute('src'))
  assert.match(psa.getAttribute('src'), /stands\/psa\.webp\?v=psa-blue-silver$/)

  window.location.hash = '#stands/psa'
  await wait(120)
  const dialogImg = one('dialog img[src*="psa.webp"]')
  assert(dialogImg, 'no psa image in the product dialog')
  console.log('dialog src:   ', dialogImg.getAttribute('src'))
  assert.match(dialogImg.getAttribute('src'), /stands\/psa\.webp\?v=psa-blue-silver$/)
  assert.equal(one('dialog h2').textContent, 'PSA Slab Stand')
  console.log('ok: psa asset wired with a fresh cache buster in both the grid and the dialog')
} finally {
  window.close()
}
