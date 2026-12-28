import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Mail,
  Menu,
  PencilRuler,
  Plus,
  Share2,
  ShoppingBag,
  Minus,
  Trash2,
  X,
} from 'lucide-react'
import '@fontsource/anton/latin-400.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource-variable/inter/wght.css'
import './styles.css'

const teamEmail = 'pullpedestal502@gmail.com'
function emailLink(subject = 'Question about SHOWCHASR stands', body = '') {
  const link = `mailto:${teamEmail}?subject=${encodeURIComponent(subject)}`
  return body
    ? `${link}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`
    : link
}

const filters = ['All stands', 'Sports', 'TCG'] as const
type Filter = (typeof filters)[number]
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
      'A stepped black base with a gold edge and the Showchasr wordmark across the front.',
  },
  {
    id: 'minimal',
    name: 'Minimalist Stand',
    type: 'Low profile',
    color: '#91b1ce',
    palette: 'Frost white',
    description:
      'Two slim white supports leave the bottom of your card in view. No front plate or lettering.',
  },
  {
    id: 'psa',
    name: 'PSA Slab Stand',
    type: 'Graded cards',
    color: '#3864cb',
    palette: 'Navy, red and white',
    description:
      'A blue base with red and white trim that picks up the colors of a PSA label. Designed for slab displays.',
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
const allStands = [...stands, ...products]
type CustomStand = (typeof stands)[number]
type Product = (typeof products)[number]
type Stand = CustomStand | Product
const slides = [
  'Kobe 8 and Charizard',
  'Gengar and Jordan 23',
  'Jordan 23 and Pikachu',
]
const questions = [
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
type Panel = 'saved' | 'build' | 'summary' | 'bag' | Stand | null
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
function Brand() {
  return (
    <a
      className="brand"
      href="#home"
      aria-label="Showchasr home"
      onClick={() => scrollToId('home')}
    >
      <svg aria-hidden="true" viewBox="0 0 48 44" fill="currentColor">
        <path d="M3 12 15 5l-4 7-5 22zM11 10 25 3l-6 8-7 27-4-4zM23 5 47 5l-9 35H14z" />
        <path fill="#0c0c0e" d="M34 9 21 26h8l-4 11 15-17h-8z" />
      </svg>
      <span className="wordmark">
        SHOW<span>CHASR</span>
      </span>
    </a>
  )
}
function Streaks() {
  return (
    <i className="streaks" aria-hidden="true">
      <i />
      <i />
      <i />
    </i>
  )
}
function Modal({
  close,
  children,
}: {
  close: () => void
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
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modalBody">
        <button className="dismiss iconBtn" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function Render({ item }: { item: Stand }) {
  return (
    <div className="render" style={{ '--color': item.color } as CSSProperties}>
      <img
        src={`./stands/${item.id}.webp`}
        loading="lazy"
        width="850"
        height="1013"
        alt={`${item.name} in ${item.palette.toLowerCase()} with a sample card`}
      />
    </div>
  )
}
function Hero({ build }: { build: () => void }) {
  const [slide, setSlide] = useState(0)
  const start = useRef(0)
  const change = (n: number) => setSlide((n + slides.length) % slides.length)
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
            <span>Your stage.</span>
          </h1>
          <p>
            Custom stands for TCG and sports cards, built around your favorite
            players, teams, and characters.
          </p>
          <div className="actions">
            <a className="btn" href="#stands">
              Explore stands <ArrowDown size={18} />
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
            if (Math.abs(diff) > 55) change(slide + Math.sign(diff))
          }}
        >
          <img
            key={slide}
            src={`./hero${slide}.webp`}
            width="1650"
            height="1111"
            alt={`${slides[slide]} custom display stand mockups`}
          />
          <div
            className="slider"
            role="group"
            aria-label="Showcase controls"
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              const next =
                (slide + (e.key === 'ArrowLeft' ? -1 : 1) + slides.length) %
                slides.length
              setSlide(next)
              if ((e.target as HTMLElement).closest('.pages')) {
                e.currentTarget
                  .querySelectorAll<HTMLButtonElement>('.pages button')
                  [next].focus()
              }
            }}
          >
            <button
              className="iconBtn"
              onClick={() => change(slide - 1)}
              aria-label="Previous showcase"
            >
              <ChevronLeft />
            </button>
            <div className="pages">
              {slides.map((s, i) => (
                <button
                  key={s}
                  aria-label={`Show ${s}`}
                  aria-pressed={i === slide}
                  onClick={() => change(i)}
                />
              ))}
            </div>
            <button
              className="iconBtn"
              onClick={() => change(slide + 1)}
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
function isShopPage() {
  return location.hash === '#shop' || location.hash === '#shop-faq'
}
function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
type TabKey = 'home' | 'shop'
/**
 * A single underline that slides between the Home and Shop tabs. It overshoots
 * the target and settles back, so the move reads as one continuous gesture.
 */
function TabIndicator({
  active,
  offset,
}: {
  active: TabKey
  offset: number
}) {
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
  const [filter, setFilter] = useState<Filter>('All stands')
  const [nav, setNav] = useState<'menu' | 'filter' | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [reference, setReference] = useState<CustomStand>()
  const [shopping, setShopping] = useState(isShopPage)
  const [view, setView] = useState<{ key: TabKey; phase: 'in' | 'out' }>(() => ({
    key: isShopPage() ? 'shop' : 'home',
    phase: 'in',
  }))
  const viewKey = useRef(view.key)
  const swap = useRef<number>()
  useEffect(() => {
    viewKey.current = view.key
  }, [view.key])
  useEffect(() => {
    function navigate() {
      const target: TabKey = isShopPage() ? 'shop' : 'home'
      setShopping(target === 'shop')
      setPanel(null)
      setNav(null)
      window.clearTimeout(swap.current)
      if (target === viewKey.current) {
        setView((v) => (v.phase === 'out' ? { ...v, phase: 'in' } : v))
        return
      }
      // Let the current page fade out before the other one fades in.
      const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches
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
    const target = document.getElementById(location.hash.slice(1))
    target?.scrollIntoView({ behavior: 'instant' })
  }, [view.key])
  const [likes, setLikes] = useState<string[]>(() => {
    const data = getLocal('saved')
    return allStands
      .filter((s) => Array.isArray(data) && data.includes(s.id))
      .map((s) => s.id)
  })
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
    for (const { id } of products) {
      const qty = data?.[id]
      if (Number.isInteger(qty) && qty > 0 && qty <= quantityLimit)
        initial[id] = qty
    }
    return initial
  })
  const items = products.filter((s) => bag[s.id])
  const count = items.reduce((sum, s) => sum + bag[s.id], 0)
  const quote = [
    'Hi SHOWCHASR! Could I get a quote for these stands?',
    ...items.map((s) => `${bag[s.id]} × ${s.name}`),
  ].join('\n')
  function changeQuantity(s: Product, qty: number) {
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
  function addButton(s: Product) {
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
              <small>{s.type}</small>
              {s.name}
            </span>
            <ArrowUpRight size={22} />
          </div>
        </button>
        {likeButton(s)}
        {'description' in s && addButton(s)}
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
            <a
              data-tab="home"
              href="#home"
              aria-current={shopping ? undefined : 'page'}
              onClick={() => scrollToId('home')}
            >
              <span className="tabText">Home</span>
            </a>
            <a
              data-tab="shop"
              href="#shop"
              aria-current={shopping ? 'page' : undefined}
              onClick={() => scrollToId('shop')}
            >
              <span className="tabText">Shop</span>
            </a>
            <TabIndicator active={shopping ? 'shop' : 'home'} offset={4} />
          </nav>
          <nav
            className={'mainNav' + (nav === 'menu' ? ' expanded' : '')}
            aria-label="Main navigation"
          >
            <a
              className="tabLink"
              data-tab="home"
              href="#home"
              aria-current={shopping ? undefined : 'page'}
              onClick={() => scrollToId('home')}
            >
              <span className="tabText">Home</span>
            </a>
            <a
              className="tabLink"
              data-tab="shop"
              href="#shop"
              aria-current={shopping ? 'page' : undefined}
              onClick={() => scrollToId('shop')}
            >
              <span className="tabText">Shop</span>
            </a>
            <div
              className="drop"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setNav(null)
              }}
            >
              <button
                aria-expanded={nav === 'filter'}
                onClick={() => setNav(nav === 'filter' ? null : 'filter')}
              >
                Stands{' '}
                <span className="chev" aria-hidden="true">
                  <ChevronDown size={16} />
                </span>
              </button>
              {/* Always mounted so it can animate open and closed. */}
              <div className={'dropdown' + (nav === 'filter' ? ' open' : '')}>
                {filters.map((f, i) => (
                  <a
                    key={f}
                    href="#stands"
                    style={{ '--i': i } as CSSProperties}
                    onClick={() => {
                      setFilter(f)
                      setNav(null)
                    }}
                  >
                    {f === 'All stands' ? f : f + ' stands'}
                  </a>
                ))}
              </div>
            </div>
            <a
              className="mobileLink"
              href="#stands"
              onClick={() => {
                setFilter('All stands')
                scrollToId('stands')
              }}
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
            <a href={shopping ? '#shop-faq' : '#faq'}>FAQ</a>
            <a href={emailLink()}>Email us</a>
            <div className="mobileLink">{customButton}</div>
            <TabIndicator active={shopping ? 'shop' : 'home'} offset={7} />
          </nav>
          <div className="navActions">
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
          {view.key === 'shop' ? (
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
                <a href="#stands">Featured stands</a>
                <a href="#custom">How it works</a>
              </div>
              <section className="wrap catalog" id="stands">
                <div className="sectionHead">
                  <h2>
                    <Streaks />
                    Featured stands
                  </h2>
                  <div
                    className="filters"
                    role="group"
                    aria-label="Filter stands"
                  >
                    {filters.map((f) => (
                      <button
                        key={f}
                        onClick={() => setFilter(f)}
                        aria-pressed={f === filter}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid" data-filter={filter}>
                  {stands
                    .filter((s) => filter === 'All stands' || s.type === filter)
                    .map(tile)}
                  <button className="newTile" onClick={() => build()}>
                    <Plus />
                    <b>Have another idea?</b>
                    <span>
                      Design your own <ArrowUpRight size={17} />
                    </span>
                  </button>
                </div>
                <p className="muted">
                  Sample designs shown. Cards and cases not included.
                </p>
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
                        'Choose a stand above or start with a player, team or character of your own.',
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
          <section
            className="wrap faq"
            id={view.key === 'shop' ? 'shop-faq' : 'faq'}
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
        </div>
      </main>
      <footer>
        <div className="wrap">
          <Brand />
          <a className="teamAddress" href={emailLink()}>
            <Mail size={16} /> {teamEmail}
          </a>
          <span>© {new Date().getFullYear()} Showchasr</span>
          <a href={shopping ? '#shop' : '#home'}>Back to top ↑</a>
        </div>
      </footer>
      {panel && (
        <Modal
          key={typeof panel === 'string' ? panel : panel.id}
          close={() => open(null)}
        >
          {panel === 'bag' ? (
            <>
              <h2 id="dialog-title">Your bag</h2>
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
                    href="#shop"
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
              {likes.length ? (
                <div className="savedGrid">
                  {allStands.filter((s) => likes.includes(s.id)).map(tile)}
                </div>
              ) : (
                <div className="empty">
                  <Heart size={38} />
                  <h3>No favorites yet</h3>
                  <p>Select the heart on a stand to save it here.</p>
                  <a className="btn" href="#stands" onClick={() => open(null)}>
                    Explore stands <ArrowDown size={18} />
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
              <p>Describe your idea to create a shareable design brief.</p>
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
                    {[
                      'Not sure yet',
                      'Graded slab',
                      'Magnetic one-touch',
                      'Top loader',
                      'Other (describe below)',
                    ].map((h) => (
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
              <Render item={panel} />
              <small>{panel.type} • Sample design</small>
              <h2 id="dialog-title">{panel.name}</h2>
              <p>
                {'description' in panel
                  ? panel.description
                  : `${panel.palette}. Customize the stand to match your card and holder.`}{' '}
                Card and case not included.
              </p>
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
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
