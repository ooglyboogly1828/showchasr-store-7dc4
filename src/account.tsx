import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  LogOut,
  Mail,
} from 'lucide-react'
import { hosted, isStatic } from './community'

type Action = 'session' | 'sign-in' | 'register' | 'sign-out'
const unavailable =
  'Could not reach SHOWCHASR. Check your connection and try again.'

async function request(
  action: Action,
  fields?: FormData,
): Promise<string | null> {
  const response = await fetch(`./api/account/${action}`, {
    method: action === 'session' ? 'GET' : 'POST',
    headers: { 'X-Showchasr': 'account', 'Content-Type': 'application/json' },
    body: fields && JSON.stringify(Object.fromEntries(fields)),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null)
  const data = await response?.json().catch(() => null)
  if (
    !response?.ok ||
    (data?.email !== null && typeof data?.email !== 'string')
  ) {
    throw new Error(data?.error || unavailable)
  }
  return data.email
}

export function useAccount() {
  const [email, setEmail] = useState<string | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const version = useRef(0)
  const submitting = useRef(false)
  const refresh = useCallback(async () => {
    if (isStatic || submitting.current) return
    const current = ++version.current
    try {
      const value = await request('session')
      if (current === version.current) setEmail(value)
    } catch {
      if (current === version.current) setEmail((previous) => previous ?? null)
    }
  }, [])
  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  async function submit(action: Exclude<Action, 'session'>, fields?: FormData) {
    if (submitting.current) return
    submitting.current = true
    version.current++
    setBusy(true)
    setError('')
    try {
      const value = await request(action, fields)
      if (value && (await request('session')) !== value) {
        throw new Error('Allow cookies for SHOWCHASR, then sign in again.')
      }
      setEmail(value)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return { email, busy, error, setError, submit }
}

export function AccountPage({
  account,
}: {
  account: ReturnType<typeof useAccount>
}) {
  const { email, busy, error, setError, submit } = account
  const [creating, setCreating] = useState(false)
  const [visible, setVisible] = useState(false)
  const registering = creating && !email
  const title = email
    ? 'My account'
    : registering
      ? 'Create account'
      : 'Sign in'
  useEffect(() => {
    const previous = document.title
    document.title = `${title} | SHOWCHASR`
    return () => {
      document.title = previous
    }
  }, [title])
  useEffect(() => {
    if (email) setCreating(false)
    setVisible(false)
  }, [email])
  useEffect(() => () => setError(''), [setError])

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (registering && fields.get('password') !== fields.get('confirmation')) {
      setError('Passwords don’t match. Please confirm your password again.')
      return
    }
    fields.delete('confirmation')
    submit(registering ? 'register' : 'sign-in', fields)
  }

  return (
    <section
      className="accountPage"
      id="sign-in"
      aria-labelledby="accountTitle"
    >
      <div className="wrap accountInner">
        <div className="accountContent">
          <div className="accountHeading">
            <div className="eyebrow">
              <i className="streaks" aria-hidden="true">
                <i />
                <i />
              </i>
              SHOWCHASR
            </div>
            <h1 id="accountTitle">
              {email ? (
                <>
                  My <span>account</span>
                </>
              ) : registering ? (
                <>
                  Create <span>account</span>
                </>
              ) : (
                <>
                  Sign <span>in</span>
                </>
              )}
            </h1>
          </div>
          {isStatic ? (
            <a className="btn" href={hosted + '#sign-in'}>
              Sign in on SHOWCHASR <ArrowRight size={18} />
            </a>
          ) : email === undefined ? (
            <p role="status">Checking your session…</p>
          ) : email ? (
            <div className="accountSummary">
              <p>
                Signed in as <strong>{email}</strong>
              </p>
              <a className="btn" href="#stands">
                Browse stands <ArrowRight size={18} />
              </a>
              <p>
                Saved stands, your bag and custom drafts stay in this browser,
                even after you sign out.
              </p>
              <button
                className="accountLink"
                disabled={busy}
                onClick={() => submit('sign-out')}
              >
                <LogOut size={17} /> {busy ? 'Signing out…' : 'Sign out'}
              </button>
              {error && <p role="alert">{error}</p>}
            </div>
          ) : (
            <>
              <form onSubmit={authenticate} method="post" aria-label={title}>
                <div>
                  <label htmlFor="accountEmail">Email address</label>
                  <div className="accountField">
                    <Mail size={19} aria-hidden="true" />
                    <input
                      id="accountEmail"
                      name="email"
                      type="email"
                      autoComplete="username"
                      placeholder="you@example.com"
                      maxLength={254}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="accountPassword">Password</label>
                  <div className="accountField">
                    <LockKeyhole size={19} aria-hidden="true" />
                    <input
                      key={String(registering)}
                      id="accountPassword"
                      name="password"
                      type={visible ? 'text' : 'password'}
                      autoComplete={
                        registering ? 'new-password' : 'current-password'
                      }
                      placeholder={
                        registering
                          ? 'At least 12 characters'
                          : 'Enter your password'
                      }
                      minLength={registering ? 12 : undefined}
                      maxLength={256}
                      required
                    />
                    <button
                      type="button"
                      className="iconBtn"
                      aria-label={visible ? 'Hide password' : 'Show password'}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </div>
                {registering && (
                  <div>
                    <label htmlFor="confirmation">Confirm password</label>
                    <div className="accountField">
                      <LockKeyhole size={19} aria-hidden="true" />
                      <input
                        id="confirmation"
                        type={visible ? 'text' : 'password'}
                        name="confirmation"
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                        maxLength={256}
                        required
                      />
                    </div>
                  </div>
                )}
                {error && <p role="alert">{error}</p>}
                <button disabled={busy} className="btn">
                  {busy
                    ? registering
                      ? 'Creating account…'
                      : 'Signing in…'
                    : title}{' '}
                  <ArrowRight size={19} />
                </button>
              </form>
              <p className="accountSwitch">
                {registering ? 'Already have an account?' : 'New to SHOWCHASR?'}{' '}
                <button
                  className="accountLink"
                  disabled={busy}
                  onClick={() => {
                    setCreating(!creating)
                    setError('')
                    setVisible(false)
                  }}
                >
                  {registering ? 'Sign in' : 'Create account'}
                </button>
              </p>
            </>
          )}
        </div>
        <img className="accountArt" src="./hero1.webp" alt="" />
      </div>
    </section>
  )
}
