/**
 * Drives the real app in jsdom to check the Stands dropdown:
 * it stays mounted, opens and closes, the chevron flips, and picking a
 * filter closes the menu and applies the filter.
 */
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const bundlePath = join(root, 'scripts', '.dropdown-bundle.js')

await build({
  entryPoints: [join(root, 'src', 'main.tsx')],
  bundle: true,
  format: 'iife',
  outfile: bundlePath,
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"development"' },
  jsx: 'automatic',
  logLevel: 'error',
})

const dom = new JSDOM(
  '<!doctype html><html><body><div id="root"></div></body></html>',
  { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'dangerously' },
)
dom.window.eval(readFileSync(bundlePath, 'utf8'))
const { document } = dom.window
const wait = () => new Promise((r) => setTimeout(r, 60))
await wait()
await wait()

let pass = 0
let fail = 0
function check(label, condition, extra = '') {
  if (condition) {
    pass++
    console.log(`  ok   ${label}`)
  } else {
    fail++
    console.log(`  FAIL ${label} ${extra}`)
  }
}

const button = [...document.querySelectorAll('.drop > button')][0]
const dropdown = document.querySelector('.drop .dropdown')
const chevron = document.querySelector('.drop > button .chev')
const links = [...document.querySelectorAll('.drop .dropdown a')]

console.log('\nDropdown structure')
check('dropdown is always mounted', !!dropdown)
check('three filter links are present', links.length === 3, `got ${links.length}`)
check('links read All stands / Sports stands / TCG stands',
  links.map((a) => a.textContent).join('|') === 'All stands|Sports stands|TCG stands',
  links.map((a) => a.textContent).join('|'))
check('chevron wrapper exists with an svg', !!chevron && !!chevron.querySelector('svg'))
check('each link carries a stagger index',
  links.length === 3 && links.every((a) => a.style.getPropertyValue('--i') !== ''),
  links.map((a) => a.style.getPropertyValue('--i')).join(','))

console.log('\nOpening and closing')
check('starts closed', !dropdown.className.includes('open'), dropdown.className)
check('starts with aria-expanded=false', button.getAttribute('aria-expanded') === 'false')

button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
await wait()
check('opens on click', dropdown.className.includes('open'), dropdown.className)
check('aria-expanded flips to true', button.getAttribute('aria-expanded') === 'true')

button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
await wait()
check('closes on second click', !dropdown.className.includes('open'), dropdown.className)
check('aria-expanded flips back to false', button.getAttribute('aria-expanded') === 'false')

console.log('\nChoosing a filter')
button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
await wait()
const sports = links.find((a) => a.textContent === 'Sports stands')
sports.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
await wait()
check('menu closes after picking a filter', !dropdown.className.includes('open'), dropdown.className)
const pressed = [...document.querySelectorAll('.filters button')]
  .filter((b) => b.getAttribute('aria-pressed') === 'true')
  .map((b) => b.textContent)
check('filter applied to the catalog', pressed.join() === 'Sports', pressed.join())
check('grid reflects the filter',
  document.querySelector('.grid')?.getAttribute('data-filter') === 'Sports',
  document.querySelector('.grid')?.getAttribute('data-filter'))

console.log('\nPicking a filter when the hash does not change')
dom.window.location.hash = '#stands'
await wait()
button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
await wait()
check('menu opened again', dropdown.className.includes('open'))
const tcg = links.find((a) => a.textContent === 'TCG stands')
tcg.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
await wait()
check('menu still closes when the hash is unchanged',
  !dropdown.className.includes('open'), dropdown.className)
check('the new filter was applied',
  document.querySelector('.grid')?.getAttribute('data-filter') === 'TCG',
  document.querySelector('.grid')?.getAttribute('data-filter'))

console.log('\nCompiled CSS')
const cssFile = readdirSync(join(root, 'dist', 'assets')).find((f) => f.endsWith('.css'))
const css = readFileSync(join(root, 'dist', 'assets', cssFile), 'utf8')
const rule = (...selectors) => {
  for (const selector of selectors) {
    const i = css.indexOf(selector)
    if (i === -1) continue
    const open = css.indexOf('{', i)
    const close = css.indexOf('}', open)
    return css.slice(open + 1, close)
  }
  return ''
}
const closed = rule('.dropdown{')
const open = rule('.dropdown.open{')
const chev = rule(
  ".drop>button[aria-expanded='true'] .chev{",
  '.drop>button[aria-expanded=true] .chev{',
)
check('.dropdown is hidden and collapsed when closed',
  /opacity:\s*0/.test(closed) &&
  /visibility:\s*hidden/.test(closed) &&
  /transform:\s*translateY\(-10px\) scale\(\.?0?\.92\)/.test(closed),
  closed)
check('.dropdown.open fades in and unfolds',
  /opacity:\s*1/.test(open) &&
  /visibility:\s*visible/.test(open) &&
  /transform:\s*translateY\(0\) scale\(1\)/.test(open),
  open)
check('open and close use different easings',
  closed.includes('.3s cubic-bezier') && open.includes('.45s cubic-bezier'),
  `${closed} || ${open}`)
check('items stagger in', /transition-delay:\s*calc\(var\(--i, 0\)/.test(rule('.dropdown.open a{')),
  rule('.dropdown.open a{'))
check('chevron rotates 180deg when expanded', /rotate\(180deg\)/.test(chev), chev)
check('chevron has its own transition', /transition:\s*transform/.test(rule('.drop>button .chev{')),
  rule('.drop>button .chev{'))
check('closed dropdown waits before hiding',
  /visibility 0s linear \.?0?\.3s/.test(closed), closed)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
