import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Camera,
  ChevronDown,
  ImagePlus,
  PencilRuler,
  Search,
  Trash2,
  Users,
} from 'lucide-react'

export const holders = [
  'Not sure yet',
  'Graded slab',
  'Magnetic one-touch',
  'Top loader',
  'Other',
]
const categories = ['TCG', 'Sports', 'Other']
const sources = ['All', 'Community', 'Featured', 'Shop'] as const
const endpoint = './api/stands'
const headers = { 'X-Showchasr': 'gallery' }
export const hosted = 'https://ooglyboogly1828-showchasr-store-7dc4.burrowapps.com/'
export const isStatic = location.hostname.endsWith('.github.io')

type Listing = {
  id: string
  name: string
  maker: string
  category: string
  description: string
  holder: string
  createdAt: number
  mine: boolean
}
export type CommunityStand = Listing & { type: 'Community' }
function asStand(item: Listing): CommunityStand {
  return { ...item, type: 'Community' }
}
export function isMakeId(id: string) {
  return /^make-[0-9a-f-]{36}$/.test(id)
}
export function standLink(id: string) {
  return new URL(`#stands/${id}`, location.href).href
}
export function photoURL(id: string, detail: boolean) {
  return `${endpoint}/${id}/photo${detail ? '' : '?thumb=1'}`
}
async function request(path = '', options?: RequestInit) {
  const response = await fetch(endpoint + path, {
    signal: AbortSignal.timeout(30000),
    ...options,
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(
      body?.error || 'Could not reach the gallery. Please try again.',
    )
  }
  return response
}

export function useCommunity(active: boolean) {
  const [posts, setPosts] = useState<CommunityStand[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const version = useRef(0)
  const refresh = useCallback(async () => {
    if (isStatic) return
    const current = ++version.current
    try {
      const response = await request()
      const data: Listing[] = await response.json()
      if (current !== version.current) return
      setPosts(data.map(asStand))
      setStatus('ready')
    } catch {
      if (current === version.current) setStatus('error')
    }
  }, [])
  useEffect(() => {
    refresh()
    if (!active) return
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [active, refresh])
  function published(post: CommunityStand) {
    version.current++
    setPosts((old) => [post, ...old.filter((p) => p.id !== post.id)])
    refresh()
  }
  async function remove(id: string) {
    await request(`/${id}`, { method: 'DELETE', headers })
    version.current++
    setPosts((old) => old.filter((p) => p.id !== id))
  }
  return { posts, status, refresh, published, remove }
}

type CatalogItem =
  { name: string; type: string; id: string; palette: string } | CommunityStand
export function Gallery<T extends CatalogItem>({
  items,
  tile,
  build,
  post,
  community,
}: {
  items: T[]
  tile: (item: T) => ReactNode
  build: () => void
  post: () => void
  community: ReturnType<typeof useCommunity>
}) {
  const [source, setSource] = useState<(typeof sources)[number]>('All')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const results = items.filter((item) => {
    const group =
      'maker' in item ? 'Community' : 'theme' in item ? 'Featured' : 'Shop'
    const kind = 'maker' in item ? item.category : item.type
    const tags =
      'maker' in item
        ? [item.maker, item.holder, item.description]
        : [item.palette, 'theme' in item ? item.theme : '']
    const search = [item.name, kind, group, ...tags].join(' ').toLowerCase()
    return (
      (source === 'All' || group === source) &&
      (!category || category === kind) &&
      query
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .every((word) => search.includes(word))
    )
  })
  const shared = source === 'All' || source === 'Community'
  const emptyCommunity = source === 'Community' && !community.posts.length
  return (
    <section className="wrap gallery" aria-label="Stand gallery">
      <div className="galleryHead">
        <h1>
          Stand <span>gallery</span>
        </h1>
        <div className="galleryActions">
          <button className="btn" onClick={build}>
            <PencilRuler size={18} /> Make your own
          </button>
          <button className="photoAction" onClick={post}>
            <Camera size={19} /> Post a stand
          </button>
        </div>
      </div>
      <div className="galleryTools">
        <div className="filters" role="group" aria-label="Stand collection">
          {sources.map((option) => (
            <button
              key={option}
              aria-pressed={source === option}
              onClick={() => setSource(option)}
            >
              {option}
            </button>
          ))}
        </div>
        <div className="searchRow">
          <label className="searchBox">
            <Search size={18} />
            <input
              aria-label="Search stands"
              type="search"
              placeholder="Search stands"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="categoryBox">
            <select
              aria-label="Stand category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All types</option>
              {Array.from(
                new Set([
                  ...categories,
                  ...items
                    .map((item) => item.type)
                    .filter((type) => type !== 'Community'),
                ]),
              ).map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
            <ChevronDown size={16} />
          </label>
        </div>
      </div>
      {shared && isStatic ? (
        <p>
          Find community stands on the{' '}
          <a className="emailLink" href={hosted + '#stands'}>
            live gallery
          </a>
          .
        </p>
      ) : (
        shared &&
        community.status !== 'ready' && (
          <p role="status">
            {community.status === 'loading' ? (
              'Loading community stands…'
            ) : (
              <>
                Community stands are unavailable.{' '}
                <button className="emailLink" onClick={community.refresh}>
                  Retry
                </button>
              </>
            )}
          </p>
        )
      )}
      <div className="grid" data-filter="All stands">
        {results.map(tile)}
      </div>
      {!results.length &&
        (!shared || (!isStatic && community.status === 'ready')) && (
          <div className="empty" role="status">
            {emptyCommunity ? (
              <>
                <Users size={36} />
                <h3>Be the first to share a stand</h3>
                <p>Got your stand? Show other collectors how it turned out.</p>
                <button className="btn" onClick={post}>
                  <Camera size={18} /> Post a stand
                </button>
              </>
            ) : (
              <>
                <h3>No matching stands</h3>
                <button
                  className="btn alt"
                  onClick={() => {
                    setQuery('')
                    setCategory('')
                    setSource('All')
                  }}
                >
                  Clear filters
                </button>
              </>
            )}
          </div>
        )}
      <p className="muted">
        Community photos show finished stands. Featured and Shop images are
        previews. Cards and cases not included.
      </p>
    </section>
  )
}

// Limit phone photos before uploading and omit the original file and its metadata.
async function preparePhoto(file: File) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 20 * 1024 * 1024
  )
    throw new Error('Choose a JPEG, PNG or WebP photo under 20 MB.')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { alpha: false })!
    for (const side of [1600, 1200, 900, 640]) {
      const scale = Math.min(
        1,
        side / Math.max(img.naturalWidth, img.naturalHeight),
      )
      canvas.width = Math.round(img.naturalWidth * scale)
      canvas.height = Math.round(img.naturalHeight * scale)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', 0.86)
      if (data.startsWith('data:image/jpeg;') && data.length < 750 * 1024)
        return data
    }
  } catch {
    throw new Error('Couldn’t read this photo. Try another image.')
  } finally {
    URL.revokeObjectURL(url)
  }
  throw new Error('Try a smaller photo.')
}

export function PublishForm({
  initial,
  onPublish,
  onBusy,
}: {
  initial?: { theme: string; holder: string; colors: string; text: string }
  onPublish: (stand: CommunityStand) => void
  onBusy: (busy: boolean) => void
}) {
  const [photo, setPhoto] = useState('')
  const [reading, setReading] = useState(false)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  async function choose(file: File) {
    setReading(true)
    setError('')
    try {
      setPhoto(await preparePhoto(file))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setReading(false)
    }
  }
  async function submit(form: HTMLFormElement) {
    if (!photo || posting || reading) return
    const fields = Object.fromEntries(new FormData(form))
    setError('')
    setPosting(true)
    onBusy(true)
    try {
      const response = await request('', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, photo }),
      })
      onPublish(asStand(await response.json()))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      onBusy(false)
      setPosting(false)
    }
  }
  return (
    <>
      <h2 id="dialog-title">Post a stand</h2>
      {isStatic ? (
        <a className="draftLink" href={hosted + '#stands'}>
          Open the live gallery to post <ArrowRight size={17} />
        </a>
      ) : (
        <>
          <p>
            Share a photo of the stand you received so other collectors can
            request one like it.
          </p>
          <form
            className="publishForm"
            onSubmit={(e) => {
              e.preventDefault()
              submit(e.currentTarget)
            }}
          >
            <div className="photoPicker">
              <input
                ref={picker}
                aria-label="Finished stand photo"
                hidden
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) choose(file)
                  e.target.value = ''
                }}
              />
              <button
                type="button"
                disabled={reading || posting}
                onClick={() => picker.current?.click()}
              >
                {photo ? (
                  <img src={photo} alt="Your finished stand preview" />
                ) : (
                  <ImagePlus size={27} />
                )}
                <span>
                  {reading
                    ? 'Preparing…'
                    : photo
                      ? 'Change photo'
                      : 'Add a photo'}
                  <small>JPEG, PNG or WebP · Up to 20 MB</small>
                </span>
              </button>
              {photo && (
                <button
                  type="button"
                  className="iconBtn"
                  aria-label="Remove photo"
                  disabled={reading || posting}
                  onClick={() => setPhoto('')}
                >
                  <Trash2 size={17} />
                </button>
              )}
            </div>
            <label>
              Stand name
              <input
                name="name"
                required
                maxLength={60}
                defaultValue={initial?.theme.slice(0, 60)}
                placeholder="e.g. Chicago 23"
              />
            </label>
            <label>
              Display name (optional)
              <input
                name="maker"
                autoComplete="off"
                maxLength={32}
                placeholder="Collector"
              />
            </label>
            <label>
              Category
              <select name="category" required defaultValue="">
                <option value="" disabled>
                  Choose a type
                </option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Card holder
              <select
                name="holder"
                defaultValue={initial?.holder.split(' (')[0]}
              >
                {holders.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </label>
            <label className="wide">
              Design details
              <textarea
                name="description"
                rows={2}
                maxLength={400}
                required
                defaultValue={[initial?.colors, initial?.text]
                  .filter(Boolean)
                  .join(' · ')}
                placeholder="Colors, lettering, size or other details…"
              />
            </label>
            <label className="consent wide">
              <input type="checkbox" required />I can share this photo and
              design publicly for others to order. No personal or order
              information is included.
            </label>
            {error && <span role="alert">{error}</span>}
            <button className="btn" disabled={!photo || reading || posting}>
              {posting ? 'Publishing…' : 'Publish to gallery'}{' '}
              <ArrowRight size={18} />
            </button>
          </form>
        </>
      )}
    </>
  )
}
