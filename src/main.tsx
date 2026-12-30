import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Mail,
  Menu,
  Moon,
  Sun,
  PencilRuler,
  Plus,
  Share2,
  ShoppingBag,
  Minus,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import '@fontsource/anton/latin-400.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource-variable/inter/wght.css'
import {
  Gallery,
  PublishForm,
  holders,
  isMakeId,
  photoURL,
  standLink,
  useCommunity,
  type CommunityStand,
} from './community'
import { AccountPage, useAccount } from './account'
import './styles.css'
import './gallery.css'
import './account.css'

const teamEmail = 'pullpedestal502@gmail.com'
function emailLink(subject = 'Question about SHOWCHASR stands', body = '') {
  const link = `mailto:${teamEmail}?subject=${encodeURIComponent(subject)}`
  return body
    ? `${link}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`
    : link
}

const stands = [
  {
    id: 'ghost',
    name: 'Gengar',
    type: 'TCG',
    color: '#9a59ed',
    palette: 'Violet, orchid and black',
    theme: 'Gengar',
    text: 'Gengar',
  },
  {
    id: 'jordan',
    name: 'Jordan 23',
    type: 'Sports',
    color: '#e43a43',
    palette: 'Chicago red, white and black',
    theme: 'Chicago Bulls',
    text: 'Jordan 23',
  },
  {
    id: 'zard',
    name: 'Charizard',
    type: 'TCG',
    color: '#fe6c24',
    palette: 'Flame orange, gold and black',
    theme: 'Charizard',
    text: 'Charizard',
  },
  {
    id: 'kobe',
    name: 'Kobe 8',
    type: 'Sports',
    color: '#eeb433',
    palette: 'Purple, gold and white',
    theme: 'Los Angeles Lakers',
    text: 'Kobe 8',
  },
  {
    id: 'chu',
    name: 'Pikachu',
    type: 'TCG',
    color: '#f7cf22',
    palette: 'Electric yellow and black',
    theme: 'Pikachu',
    text: 'Pikachu',
  },
]
const products = [
  {
    id: 'classic',
    name: 'Classic Stand',
    type: 'Signature',
    color: '#d19a28',
    palette: 'Black and gold',
    description:
      'Your card slides into the front rails and leans back against a solid black panel. Fine gold trim lines the edges of the matte black frame and base.',
  },
  {
    id: 'minimal',
    name: 'Minimalist Stand',
    type: 'Low profile',
    color: '#91b1ce',
    palette: 'Frost white',
    description:
      'A single frost-white base holds your top loader at a slight angle. The low front lip keeps the card artwork in view.',
  },
  {
    id: 'psa',
    name: 'PSA Slab Stand',
    type: 'Graded cards',
    color: '#2b3f8f',
    palette: 'Deep blue with silver trim',
    description:
      'A single deep-blue cradle with fine silver trim tracing the frame, the pocket and the base. Designed for slab displays.',
  },
  {
    id: 'pokeball',
    name: 'Poké Ball Stand',
    type: 'TCG',
    color: '#f33142',
    palette: 'Red, white and black',
    description:
      'A rounded red and white base with a black center stripe and a raised Poké Ball button.',
  },
  {
    id: 'masterball',
    name: 'Master Ball Stand',
    type: 'TCG',
    color: '#a043e9',
    palette: 'Purple, pink and white',
    description:
      'A purple shell with pink accents and a white M above the center button, inspired by the Master Ball.',
  },
]
const originals = [...stands, ...products]
type CustomStand = (typeof stands)[number]
type Product = (typeof products)[number]
type Orderable = Product | CommunityStand
type Stand = CustomStand | Orderable
// Each photo has extra backdrop on the left. Center the stand pair in the 5:4 frame.
const slides = [
  { image: 'hero1.webp', title: 'Gengar and Jordan 23', position: '90% center' },
  { image: 'hero0.webp', title: 'Kobe 8 and Charizard', position: '91% center' },
  { image: 'hero2.webp', title: 'Jordan 23 and Pikachu', position: '92% center' },
]
const questions = [
  [
    'Can I order a stand another collector posted?',
    'Yes. In Stands, choose Community, open the photo and add the design to your bag. Email for a quote and we’ll confirm the details, availability and price before you order.',
  ],
  [
    'How do I share a stand I received?',
    'Choose Post a stand in the Stands gallery. Only the photo and details you submit there are public. Your private design notes stay private. To remove your post, open it in the same browser and select Remove post, or email us with its link.',
  ],
  [
    'Can I design a stand for a card that isn’t shown?',
    'Yes. Start a custom design and enter your player, team, character or other theme. Choose the colors and lettering you’d like on the front.',
  ],
  [
    'What kind of card holder should I select?',
    'Choose the case your card is in: a graded slab, a magnetic one-touch, or a top loader. Include the brand and thickness in your notes if you know them. If you’re unsure, select “Not sure yet.”',
  ],
  [
    'Is the trading card included?',
    'The designs are for the stand only. The cards and cases in these mockups illustrate how your collection could look on display.',
  ],
  [
    'How do I get a price?',
    'Add stands to your bag, then choose “Email for a quote.” For a custom stand, review your design and choose “Email design.” You can edit the email before sending it. Neither option places an order.',
  ],
]
const blank = {
  theme: '',
  text: '',
  colors: '',
  holder: 'Not sure yet',
  notes: '',
}
type Draft = typeof blank
type Panel =
  'post' | 'postDraft' | 'saved' | 'build' | 'summary' | 'bag' | Stand | null
const quantityLimit = 99
type Bag = Record<string, number>
function getLocal(key: string) {
  try {
    return JSON.parse(localStorage.getItem('showchasr:' + key) || 'null')
  } catch {
    return null
  }
}
function store(key: string, value: unknown) {
  try {
    localStorage.setItem('showchasr:' + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
function ThemeButton() {
  const [light, setLight] = useState(() => document.documentElement.dataset.theme === 'light')
  const label = light ? 'Switch to dark mode' : 'Switch to light mode'

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = light ? 'light' : 'dark'
    store('theme', root.dataset.theme)
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content', getComputedStyle(root).getPropertyValue('--bg').trim(),
    )
  }, [light])

  function toggleTheme() {
    const update = () => setLight(current => !current)
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update()
    } else {
      // Commit the whole theme, including the wordmark, before the new snapshot.
      document.startViewTransition(() => flushSync(update))
    }
  }

  return (
    <button
      className="iconBtn themeButton"
      aria-label={label}
      title={label}
      onClick={toggleTheme}
    >
      {light ? <Moon size={21} /> : <Sun size={21} />}
    </button>
  )
}
function Brand() {
  return (
    <a
      className="brand"
      href="#home"
      aria-label="Showchasr home"
      onClick={() => scrollToId('home')}
    >
      <img src="./mark.svg?v=signature-s" width="46" height="48" alt="" />
      <img src="./wordmark.svg?v=flash" width="207" height="32" alt="SHOWCHASR" />
    </a>
  )
}
function Streaks() {
  return (
    <i className="streaks" aria-hidden="true">
      <i />
      <i />
    </i>
  )
}
function Modal({
  close,
  busy,
  children,
}: {
  close: () => void
  busy: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (!busy && e.target === ref.current) close()
      }}
    >
      <div className="modalBody">
        <button
          className="dismiss iconBtn"
          aria-label="Close"
          disabled={busy}
          onClick={close}
        >
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function Render({ item, detail = false }: { item: Stand; detail?: boolean }) {
  if ('maker' in item)
    return (
      <div className="render studio customerPhoto">
        <img
          loading="lazy"
          src={photoURL(item.id, detail)}
          alt={`${item.name} photographed by ${item.maker}`}
        />
      </div>
    )
  const studio = item.id === 'minimal' || item.id === 'classic'
  const standOnly = detail && item.id === 'minimal'
  // Bump a product's version string when its artwork changes.
  const version = !standOnly
    ? item.id === 'psa'
      ? '?v=psa-deep-blue'
      : studio
        ? '?v=psa-slab'
        : ''
    : ''
  const size = item.id === 'classic' ? 1200 : standOnly ? 1100 : 850
  return (
    <div
      className={studio ? 'render studio' : 'render'}
      // The deep-blue stand needs a brighter halo behind it than the default
      // gives, or it sinks into the tile.
      style={
        {
          '--color': item.color,
          '--halo': item.id === 'psa' ? '52%' : '36%',
        } as CSSProperties
      }
    >
      <img
        src={`./stands/${item.id}${standOnly ? '-detail' : ''}.webp${version}`}
        loading="lazy"
        width={size}
        height={studio ? size : 1013}
        alt={
          standOnly
            ? 'Frost-white Minimalist Stand showing the angled top loader slot'
            : `${item.name} in ${item.palette.toLowerCase()} with a sample card`
        }
      />
    </div>
  )
}
function slideIndex(position: number) {
  return ((position % slides.length) + slides.length) % slides.length
}

function Hero({ build }: { build: () => void }) {
  const [position, setPosition] = useState(0)
  const slide = slideIndex(position)
  const start = useRef(0)
  const move = (steps: number) => setPosition((current) => current + steps)
  return (
    <section className="hero" aria-label="Custom card stand showcase">
      <div className="wrap heroInner">
        <div className="intro">
          <div className="eyebrow">
            <Streaks />
            Custom card stands
          </div>
          <h1>
            Your cards.
            <br />
            <span>Your stage</span>
          </h1>
          <p>
            Custom stands for TCG and sports cards, built around your favorite
            players, teams, and characters.
          </p>
          <div className="actions">
            <a className="btn" href="#stands">
              Explore stands <ArrowRight size={18} />
            </a>
            <button className="btn alt" onClick={build}>
              <PencilRuler size={18} />
              Design yours
            </button>
          </div>
        </div>
        <div
          className="showcase"
          onTouchStart={(e) => (start.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const diff = start.current - e.changedTouches[0].clientX
            if (Math.abs(diff) > 55) move(Math.sign(diff))
          }}
        >
          <div className="showcaseWindow">
            {/* Key by continuous position so wrapping never reverses the transition. */}
            {[-2, -1, 0, 1, 2].map((offset) => {
              const index = slideIndex(position + offset)
              return (
                <img
                  key={position + offset}
                  src={`./${slides[index].image}`}
                  width="1650"
                  height="1111"
                  draggable={false}
                  style={{
                    transform: `translateX(${offset * 100}%)`,
                    objectPosition: slides[index].position,
                  }}
                  alt={offset === 0 ? `${slides[index].title} custom display stand mockups` : ''}
                />
              )
            })}
          </div>
          <div
            className="slider"
            role="group"
            aria-label="Showcase controls"
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              const step = e.key === 'ArrowLeft' ? -1 : 1
              move(step)
              if ((e.target as HTMLElement).closest('.pages')) {
                const next = slideIndex(slide + step)
                e.currentTarget
                  .querySelectorAll<HTMLButtonElement>('.pages button')
                  [next].focus()
              }
            }}
          >
            <button
              className="iconBtn"
              onClick={() => move(-1)}
              aria-label="Previous showcase"
            >
              <ChevronLeft />
            </button>
            <div className="pages" style={{ '--slide': slide } as CSSProperties}>
              {slides.map(({ title }, i) => (
                <button
                  key={title}
                  aria-label={`Show ${title}`}
                  aria-pressed={i === slide}
                  onClick={() => move(i - slide)}
                />
              ))}
            </div>
            <button
              className="iconBtn"
              onClick={() => move(1)}
              aria-label="Next showcase"
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
const tabs = ['home', 'stands', 'shop'] as const
type TabKey = (typeof tabs)[number] | 'sign-in'
function currentTab(): TabKey {
  if (location.hash === '#sign-in') return 'sign-in'
  if (
    location.hash.startsWith('#stands/') ||
    location.hash === '#stands' ||
    location.hash === '#stands-faq'
  )
    return 'stands'
  return location.hash === '#shop' || location.hash === '#shop-faq'
    ? 'shop'
    : 'home'
}
function scrollToId(id: string) {
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function PageLinks({
  active,
  mobile = false,
}: {
  active: TabKey
  mobile?: boolean
}) {
  return (
    <>
      {tabs.map((tab) => (
        <a
          key={tab}
          className={mobile ? undefined : 'tabLink'}
          data-tab={tab}
          href={`#${tab}`}
          aria-current={active === tab ? 'page' : undefined}
          onClick={() => scrollToId(tab)}
        >
          <span className="tabText">{tab[0].toUpperCase() + tab.slice(1)}</span>
        </a>
      ))}
      {active !== 'sign-in' && (
        <TabIndicator active={active} offset={mobile ? 4 : 7} />
      )}
    </>
  )
}
function TabIndicator({ active, offset }: { active: TabKey; offset: number }) {
  const [style, setStyle] = useState<CSSProperties>({ opacity: 0 })
  const [settled, setSettled] = useState(false)
  const placed = useRef(false)
  const self = useRef<HTMLSpanElement>(null)
  const measure = useCallback(() => {
    const nav = self.current?.closest('nav')
    const text = nav?.querySelector<HTMLElement>(
      `[data-tab="${active}"] .tabText`,
    )
    if (!nav || !text) return
    const navRect = nav.getBoundingClientRect()
    // Absolute children sit against the padding box, so skip the border.
    const originX = navRect.left + nav.clientLeft
    const originY = navRect.top + nav.clientTop
    const rect = text.getBoundingClientRect()
    setStyle({
      opacity: 1,
      transform: `translateX(${rect.left - originX}px)`,
      width: `${rect.width}px`,
      top: `${rect.bottom - originY + offset}px`,
    })
    // The first placement should not slide in from the edge.
    if (placed.current) setSettled(true)
    else placed.current = true
  }, [active, offset])
  useLayoutEffect(measure, [measure])
  useEffect(() => {
    window.addEventListener('resize', measure)
    document.fonts?.ready.then(measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])
  return (
    <span
      ref={self}
      className={'tabIndicator' + (settled ? '' : ' instant')}
      style={style}
      aria-hidden="true"
    />
  )
}
function App() {
  const [nav, setNav] = useState<'menu' | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [reference, setReference] = useState<CustomStand>()
  const [active, setActive] = useState(currentTab)
  const [busy, setBusy] = useState(false)
  const [requested, setRequested] = useState(() => location.hash.split('/')[1])
  const account = useAccount()
  const accountLabel = account.email ? 'My account' : 'Sign in'
  const community = useCommunity(active === 'stands')
  const allStands: Stand[] = [...community.posts, ...originals]
  const available: Orderable[] = [...products, ...community.posts]
  const [view, setView] = useState<{ key: TabKey; phase: 'in' | 'out' }>(
    () => ({
      key: active,
      phase: 'in',
    }),
  )
  const viewKey = useRef(view.key)
  const swap = useRef<number>()
  useEffect(() => {
    viewKey.current = view.key
  }, [view.key])
  useEffect(() => {
    function navigate() {
      const target = currentTab()
      setActive(target)
      setRequested(target === 'stands' ? location.hash.split('/')[1] : '')
      setPanel(null)
      setNav(null)
      window.clearTimeout(swap.current)
      if (target === viewKey.current) {
        setView((v) => (v.phase === 'out' ? { ...v, phase: 'in' } : v))
        return
      }
      // Let the current page fade out before the other one fades in.
      const delay = window.matchMedia('(prefers-reduced-motion: reduce)')
        .matches
        ? 0
        : 170
      setView((v) => ({ ...v, phase: 'out' }))
      swap.current = window.setTimeout(() => {
        setView({ key: target, phase: 'in' })
      }, delay)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useLayoutEffect(() => {
    // A link can target a section that was not mounted on the previous page.
    const target = document.getElementById(
      view.key === 'sign-in' ? 'home' : location.hash.slice(1).split('/')[0],
    )
    target?.scrollIntoView({ behavior: 'instant' })
  }, [view.key])
  const [likes, setLikes] = useState<string[]>(() => {
    const data = getLocal('saved')
    return Array.isArray(data)
      ? data.filter(
          (id) =>
            typeof id === 'string' &&
            (originals.some((s) => s.id === id) || isMakeId(id)),
        )
      : []
  })
  const requestedStand = allStands.find((stand) => stand.id === requested)
  useEffect(() => {
    if (view.key !== 'stands' || !requestedStand) return
    setFeedback('')
    setPanel(requestedStand)
    setRequested('')
  }, [requestedStand, view.key])
  const [draft, setDraft] = useState<Draft>(() => ({
    ...blank,
    ...getLocal('draft'),
  }))
  const [hasBrief, setHasBrief] = useState(() => !!getLocal('draft'))
  const [feedback, setFeedback] = useState('')
  const [persisted, setPersisted] = useState(true)
  const [bagSaved, setBagSaved] = useState(true)
  const [bag, setBag] = useState<Bag>(() => {
    const data = getLocal('bag')
    const initial: Bag = {}
    for (const id of Object.keys(data || {})) {
      if (!products.some((s) => s.id === id) && !isMakeId(id)) continue
      const qty = data?.[id]
      if (Number.isInteger(qty) && qty > 0 && qty <= quantityLimit)
        initial[id] = qty
    }
    return initial
  })
  const items = available.filter((s) => bag[s.id])
  const missing = Object.keys(bag).length !== items.length
  const savedItems = allStands.filter((s) => likes.includes(s.id))
  const count = items.reduce((sum, s) => sum + bag[s.id], 0)
  const quote = [
    'Hi SHOWCHASR! Could I get a quote for these stands?',
    ...items.map(
      (s) =>
        `${bag[s.id]} × ${s.name}` +
        ('maker' in s
          ? ` by ${s.maker} (${s.holder})\n${standLink(s.id)}`
          : ''),
    ),
  ].join('\n')
  function changeQuantity(s: Orderable, qty: number) {
    const next = { ...bag, [s.id]: qty }
    if (!qty) delete next[s.id]
    setBag(next)
    setBagSaved(store('bag', next))
    setFeedback('')
  }
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!header.current?.contains(e.target as Node)) setNav(null)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        header.current
          ?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
          ?.focus()
        setNav(null)
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  function open(p: Panel) {
    if (location.hash.startsWith('#stands/')) {
      history.replaceState(null, '', '#stands')
      setRequested('')
    }
    setNav(null)
    setPanel(p)
    setFeedback('')
  }
  function build(s?: CustomStand) {
    setReference(s)
    if (s)
      setDraft({ ...blank, theme: s.theme, colors: s.palette, text: s.text })
    open('build')
  }
  function likeButton(s: Stand) {
    const liked = likes.includes(s.id)
    return (
      <button
        className="heart iconBtn"
        aria-pressed={liked}
        aria-label={`${liked ? 'Unsave' : 'Save'} ${s.name}`}
        onClick={() => {
          const next = liked
            ? likes.filter((id) => id !== s.id)
            : [...likes, s.id]
          setLikes(next)
          setPersisted(store('saved', next))
        }}
      >
        <Heart size={20} fill={liked ? 'currentColor' : 'none'} />
      </button>
    )
  }
  function addButton(s: Orderable) {
    const full = bag[s.id] === quantityLimit
    return (
      <button
        className="btn addStand"
        onClick={() => {
          if (!full) changeQuantity(s, (bag[s.id] || 0) + 1)
          open('bag')
        }}
        aria-label={full ? 'View bag' : `Add ${s.name} to bag`}
      >
        <ShoppingBag size={17} /> {full ? 'View bag' : 'Add to bag'}
      </button>
    )
  }
  function tile(s: Stand) {
    return (
      <article className="tile" key={s.id}>
        <button className="product" onClick={() => open(s)}>
          <Render item={s} />
          <div className="productTitle">
            <span>
              <small>
                {'maker' in s ? `Community · ${s.category}` : s.type}
              </small>
              {s.name}
              {'maker' in s && <span className="credit">by {s.maker}</span>}
            </span>
            <ArrowUpRight size={22} />
          </div>
        </button>
        {likeButton(s)}
        {'description' in s && view.key !== 'stands' && addButton(s)}
      </article>
    )
  }
  const brief = `SHOWCHASR — Custom stand request\nTheme: ${draft.theme.trim()}\nLettering: ${draft.text.trim() || 'None'}\nColors: ${draft.colors.trim() || 'Match the card'}\nHolder: ${draft.holder}${draft.notes.trim() ? '\nNotes: ' + draft.notes.trim() : ''}`
  const canShare = typeof navigator.share === 'function'
  async function share(copy = false) {
    const text = panel === 'bag' ? quote : brief
    const title =
      panel === 'bag' ? 'Stand quote request' : 'Custom stand request'
    if (!copy && navigator.share) {
      try {
        await navigator.share({ title, text })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      setFeedback('Copied to clipboard')
    } catch {
      setFeedback('Select the text above to copy it.')
    }
  }
  const customButton = (
    <button className="btn" onClick={() => build()}>
      Custom design <ArrowUpRight size={18} />
    </button>
  )
  return (
    <div id="home">
      <header ref={header}>
        <div
          className="wrap navBar"
          onClick={(e) => {
            if ((e.target as Element).closest('a')) setNav(null)
          }}
        >
          <Brand />
          <nav className="tabs" aria-label="Primary pages">
            <PageLinks active={active} mobile />
          </nav>
          <nav
            className={'mainNav' + (nav === 'menu' ? ' expanded' : '')}
            aria-label="Main navigation"
          >
            <PageLinks active={active} />
            <a className="mobileLink" href="#sign-in">
              {accountLabel}
            </a>
            <a
              className="mobileLink"
              href="#featured"
              onClick={() => scrollToId('featured')}
            >
              Featured stands
            </a>
            <a
              className="mobileLink"
              href="#custom"
              onClick={() => scrollToId('custom')}
            >
              How it works
            </a>
            <a
              href={
                active === 'home' || active === 'sign-in'
                  ? '#faq'
                  : `#${active}-faq`
              }
            >
              FAQ
            </a>
            <a href={emailLink()}>Email us</a>
            <div className="mobileLink">{customButton}</div>
          </nav>
          <div className="navActions">
            <ThemeButton />
            <a
              className={'accountNav' + (account.email ? ' signedIn' : '')}
              href="#sign-in"
              aria-label={accountLabel}
              title={accountLabel}
              aria-current={active === 'sign-in' ? 'page' : undefined}
            >
              <UserRound size={21} />
              <span>{accountLabel}</span>
            </a>
            <button
              className="iconBtn favorites"
              aria-label={`Saved stands (${likes.length})`}
              onClick={() => open('saved')}
            >
              <Heart size={22} />
              {likes.length > 0 && <b>{likes.length}</b>}
            </button>
            <button
              className="iconBtn favorites"
              aria-label={`Shopping bag (${count})`}
              onClick={() => open('bag')}
            >
              <ShoppingBag size={21} />
              {count > 0 && <b>{count}</b>}
            </button>
            {customButton}
            <button
              className="iconBtn burger"
              aria-label="Navigation menu"
              aria-expanded={nav === 'menu'}
              onClick={() => setNav(nav === 'menu' ? null : 'menu')}
            >
              {nav === 'menu' ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className={'page ' + view.phase}>
          {view.key === 'sign-in' ? (
            <AccountPage account={account} />
          ) : view.key === 'stands' ? (
            <div id="stands">
              {requested &&
                community.status === 'ready' &&
                !requestedStand && (
                  <p role="status" className="wrap muted">
                    That stand is no longer available.
                  </p>
                )}
              <Gallery
                items={allStands}
                tile={tile}
                build={() => build()}
                post={() => open('post')}
                community={community}
              />
            </div>
          ) : view.key === 'shop' ? (
            <section className="wrap shop" id="shop">
              <div className="eyebrow">
                <Streaks />
                Showchasr collection
              </div>
              <h1>
                Shop <span>stands</span>
              </h1>
              <p>
                Need help choosing a stand?{' '}
                <a className="emailLink" href={emailLink()}>
                  Email our team
                </a>
              </p>
              <div className="grid" data-filter="All stands">
                {products.map(tile)}
                <button className="newTile" onClick={() => build()}>
                  <PencilRuler />
                  <b>Want a custom stand?</b>
                  <span>
                    Design your own <ArrowUpRight size={17} />
                  </span>
                </button>
              </div>
              <p className="muted">
                Design previews only. Cards and cases not included.
              </p>
            </section>
          ) : (
            <>
              <Hero build={() => build()} />
              <div className="wrap jumpBar">
                <span className="jumpLabel">On this page</span>
                <a href="#featured">Featured stands</a>
                <a href="#custom">How it works</a>
              </div>
              <section className="wrap catalog" id="featured">
                <h2>
                  <Streaks />
                  Featured stands
                </h2>
                <div className="featuredSoon">
                  <img src="./mark.svg?v=signature-s" width="46" height="48" alt="" />
                  <p>Coming soon</p>
                  <a href="#stands">
                    Browse all stands{' '}
                    <ArrowRight size={17} aria-hidden="true" />
                  </a>
                </div>
              </section>
              <section className="how" id="custom">
                <div className="wrap">
                  <h2>
                    <Streaks />
                    How it works
                  </h2>
                  <div className="steps">
                    {[
                      [
                        'Pick your theme',
                        'Choose a stand from the gallery or start with a player, team or character of your own.',
                      ],
                      [
                        'Make it yours',
                        'Specify your holder, front lettering, colors and any artwork you have in mind.',
                      ],
                      [
                        'Share your design',
                        'Save the details to this device or share them as a starting point for a quote.',
                      ],
                    ].map(([title, desc], i) => (
                      <div key={title}>
                        <b>0{i + 1}</b>
                        <h3>{title}</h3>
                        <p>{desc}</p>
                      </div>
                    ))}
                  </div>
                  <button className="btn" onClick={() => build()}>
                    Design your stand <ArrowRight size={18} />
                  </button>
                </div>
              </section>
            </>
          )}
          {view.key !== 'sign-in' && (
            <section
              className="wrap faq"
              id={view.key === 'home' ? 'faq' : `${view.key}-faq`}
            >
              <h2>
                <Streaks />
                FAQ
              </h2>
              <div>
                {questions.map(([q, a]) => (
                  <details key={q}>
                    <summary>
                      {q}
                      <Plus size={20} />
                    </summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
      <footer>
        <div className="wrap">
          <Brand />
          <a className="teamAddress" href={emailLink()}>
            <Mail size={16} /> {teamEmail}
          </a>
          <span>© {new Date().getFullYear()} Showchasr</span>
          <a href={`#${active}`}>Back to top ↑</a>
        </div>
      </footer>
      {panel && (
        <Modal
          key={typeof panel === 'string' ? panel : panel.id}
          busy={busy}
          close={() => open(null)}
        >
          {panel === 'post' || panel === 'postDraft' ? (
            <PublishForm
              initial={panel === 'postDraft' ? draft : undefined}
              onBusy={setBusy}
              onPublish={(post) => {
                community.published(post)
                open(post)
                location.hash = `stands/${post.id}`
              }}
            />
          ) : panel === 'bag' ? (
            <>
              <h2 id="dialog-title">Your bag</h2>
              {missing && (
                <p role="status">
                  {community.status === 'loading' ? (
                    'Loading community stands…'
                  ) : community.status === 'error' ? (
                    <>
                      Some stands could not load.{' '}
                      <button className="emailLink" onClick={community.refresh}>
                        Retry
                      </button>
                    </>
                  ) : (
                    'A community stand is no longer available and has been excluded.'
                  )}
                </p>
              )}
              {count ? (
                <>
                  <p>
                    Email us your list for a quote. You can add questions before
                    sending. This won’t place an order.
                  </p>
                  {items.map((s) => (
                    <div className="bagLine" key={s.id}>
                      <Render item={s} />
                      <div>
                        <strong>{s.name}</strong>
                        {'maker' in s && (
                          <span className="credit">by {s.maker}</span>
                        )}
                        <div className="quantity">
                          <button
                            aria-label={`Decrease ${s.name} quantity`}
                            disabled={bag[s.id] === 1}
                            onClick={() => changeQuantity(s, bag[s.id] - 1)}
                          >
                            <Minus size={16} />
                          </button>
                          <output aria-label={`${s.name} quantity`}>
                            {bag[s.id]}
                          </output>
                          <button
                            aria-label={`Increase ${s.name} quantity`}
                            disabled={bag[s.id] === quantityLimit}
                            onClick={() => changeQuantity(s, bag[s.id] + 1)}
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      </div>
                      <button
                        className="iconBtn"
                        aria-label={`Remove ${s.name}`}
                        onClick={() => changeQuantity(s, 0)}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                  <a
                    className="btn emailRequest"
                    href={emailLink('Stand quote request', quote)}
                  >
                    <Mail size={18} /> Email for a quote
                  </a>
                  <div className="textActions">
                    {canShare && (
                      <button onClick={() => share()}>
                        <Share2 size={17} /> Share list
                      </button>
                    )}
                    <button onClick={() => share(true)}>
                      <Copy size={17} /> Copy list
                    </button>
                  </div>
                  {feedback.startsWith('Select') && <pre>{quote}</pre>}
                  <p role="status">{feedback}</p>
                  {!bagSaved && (
                    <p>Storage unavailable. Copy your list before leaving.</p>
                  )}
                  <a
                    className="draftLink"
                    href={active === 'stands' ? '#stands' : '#shop'}
                    onClick={() => open(null)}
                  >
                    Continue shopping <ArrowRight size={17} />
                  </a>
                </>
              ) : (
                <div className="empty">
                  <ShoppingBag size={38} />
                  <h3>Your bag is empty</h3>
                  <a className="btn" href="#shop" onClick={() => open(null)}>
                    Shop stands <ArrowRight size={18} />
                  </a>
                </div>
              )}
            </>
          ) : panel === 'saved' ? (
            <>
              <h2 id="dialog-title">Saved stands</h2>
              {hasBrief && (
                <button
                  className="draftLink"
                  onClick={() => {
                    setReference(undefined)
                    setDraft(getLocal('draft') || draft)
                    open('summary')
                  }}
                >
                  View saved design <ArrowRight size={18} />
                </button>
              )}
              {likes.length > savedItems.length && (
                <p role="status">
                  {community.status === 'loading'
                    ? 'Loading saved stands…'
                    : 'Some saved stands are unavailable.'}
                </p>
              )}
              {savedItems.length ? (
                <div className="savedGrid">{savedItems.map(tile)}</div>
              ) : (
                <div className="empty">
                  <Heart size={38} />
                  <h3>No favorites yet</h3>
                  <p>Select the heart on a stand to save it here.</p>
                  <a className="btn" href="#stands" onClick={() => open(null)}>
                    Explore stands <ArrowRight size={18} />
                  </a>
                </div>
              )}
              <p className="muted">
                {persisted
                  ? 'Saved on this browser only.'
                  : 'Browser storage unavailable. Favorites won’t persist.'}
              </p>
            </>
          ) : panel === 'build' ? (
            <>
              {reference && (
                <figure className="reference">
                  <Render item={reference} />
                  <figcaption>Starting design: {reference.name}</figcaption>
                </figure>
              )}
              <h2 id="dialog-title">Design your stand</h2>
              <div>
                <p>Describe your idea for a private quote.</p>
                <button
                  className="draftLink postLink"
                  onClick={() => open('postDraft')}
                >
                  <Camera size={18} /> Already received it? Post a photo
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!draft.theme.trim()) {
                    setFeedback('Please add your theme.')
                    return
                  }
                  open('summary')
                }}
              >
                <label>
                  Theme or player
                  <input
                    value={draft.theme}
                    onChange={(e) =>
                      setDraft({ ...draft, theme: e.target.value })
                    }
                    maxLength={100}
                    required
                    placeholder="e.g. Chicago Bulls"
                  />
                </label>
                <label>
                  Front lettering
                  <input
                    value={draft.text}
                    onChange={(e) =>
                      setDraft({ ...draft, text: e.target.value })
                    }
                    maxLength={48}
                    placeholder="e.g. JORDAN 23"
                  />
                </label>
                <label>
                  Colors
                  <input
                    value={draft.colors}
                    onChange={(e) =>
                      setDraft({ ...draft, colors: e.target.value })
                    }
                    maxLength={100}
                    placeholder="Match the card"
                  />
                </label>
                <label>
                  Card holder
                  <select
                    value={draft.holder}
                    onChange={(e) =>
                      setDraft({ ...draft, holder: e.target.value })
                    }
                  >
                    {holders
                      .map((value) =>
                        value === 'Other' ? 'Other (describe below)' : value,
                      )
                      .map((h) => (
                        <option key={h}>{h}</option>
                      ))}
                  </select>
                </label>
                <label>
                  Extra details
                  <textarea
                    rows={2}
                    value={draft.notes}
                    onChange={(e) =>
                      setDraft({ ...draft, notes: e.target.value })
                    }
                    maxLength={600}
                    placeholder="Logo, holder size, quantity…"
                  />
                </label>
                {feedback && <span role="alert">{feedback}</span>}
                <button className="btn">
                  Review design <ArrowRight size={18} />
                </button>
              </form>
            </>
          ) : panel === 'summary' ? (
            <>
              <h2 id="dialog-title">Your design</h2>
              <p>
                Email your design to our team to discuss pricing and next steps.
                This won’t place an order.
              </p>
              <pre>{brief}</pre>
              <button
                className="draftLink postLink"
                onClick={() => open('postDraft')}
              >
                <Camera size={18} /> Post a photo of your finished stand
              </button>
              <a
                className="btn emailRequest"
                href={emailLink('Custom stand request', brief)}
              >
                <Mail size={18} /> Email design
              </a>
              <div className="actions">
                <button
                  className="btn alt"
                  onClick={() => {
                    const ok = store('draft', draft)
                    if (ok) setHasBrief(true)
                    setFeedback(
                      ok
                        ? 'Saved to your favorites on this browser.'
                        : 'Storage unavailable. Copy the brief instead.',
                    )
                  }}
                >
                  <Check size={17} />
                  Save design
                </button>
                <button className="btn alt" onClick={() => share()}>
                  <Share2 size={17} />
                  Share
                </button>
              </div>
              <div className="textActions">
                <button onClick={() => open('build')}>Edit design</button>
                <button onClick={() => share(true)}>
                  <Copy size={15} /> Copy text
                </button>
              </div>
              <p role="status">{feedback}</p>
            </>
          ) : (
            <>
              <Render item={panel} detail />
              <small>
                {panel.type} •{' '}
                {'maker' in panel
                  ? panel.category
                  : panel.id === 'minimal'
                    ? 'Top loader'
                    : 'Sample design'}
              </small>
              <h2 id="dialog-title">{panel.name}</h2>
              <p>
                {'maker' in panel && (
                  <strong className="byline">
                    By {panel.maker} · {panel.holder}
                  </strong>
                )}
                {'description' in panel
                  ? panel.description
                  : `${panel.palette}. Customize the stand to match your card and holder.`}{' '}
                {'maker' in panel ? (
                  <span className="credit">Card and case not included.</span>
                ) : (
                  'Card and case not included.'
                )}
              </p>
              <div className="standActions">
                <div className="actions">
                  {'description' in panel ? (
                    addButton(panel)
                  ) : (
                    <button className="btn" onClick={() => build(panel)}>
                      Customize this stand <ArrowRight size={18} />
                    </button>
                  )}
                  {likeButton(panel)}
                </div>
                {'maker' in panel && (
                  <>
                    <p className="muted">
                      Request a quote for this design from your bag.
                    </p>
                    <div className="textActions">
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              standLink(panel.id),
                            )
                            setFeedback('Link copied')
                          } catch {
                            setFeedback(standLink(panel.id))
                          }
                        }}
                      >
                        <Copy size={16} />
                        Copy link
                      </button>
                      {panel.mine ? (
                        <button
                          disabled={busy}
                          onClick={async () => {
                            if (
                              !window.confirm(
                                'Remove this stand and its photo from the public gallery?',
                              )
                            )
                              return
                            setBusy(true)
                            try {
                              await community.remove(panel.id)
                              if (bag[panel.id]) changeQuantity(panel, 0)
                              const next = likes.filter((id) => id !== panel.id)
                              setLikes(next)
                              setPersisted(store('saved', next))
                              open(null)
                            } catch {
                              setFeedback(
                                'Could not remove this stand. Please try again.',
                              )
                            } finally {
                              setBusy(false)
                            }
                          }}
                        >
                          <Trash2 size={16} />
                          Remove post
                        </button>
                      ) : (
                        <a
                          href={emailLink(
                            'Report a stand',
                            `Please review ${standLink(panel.id)}\nReason: `,
                          )}
                        >
                          Report
                        </a>
                      )}
                    </div>
                    {feedback && <p role="status">{feedback}</p>}
                  </>
                )}
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
