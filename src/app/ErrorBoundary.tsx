import { Component, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface State {
  error: Error | null
  key: string
}

/**
 * Catches render errors in a page so one broken sim shows a message instead
 * of blanking the whole site. Resets when the URL changes.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, key: location.pathname }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  static getDerivedStateFromProps(_: unknown, state: State) {
    return location.pathname !== state.key ? { error: null, key: location.pathname } : null
  }

  componentDidCatch(error: Error) {
    console.error('[Intuition] page crashed:', error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="container holding">
        <p className="eyebrow">Something broke</p>
        <h1 className="headline">This page hit an error.</h1>
        <p className="lede">{this.state.error.message}</p>
        <div className="holding-ctas">
          <button className="btn btn-primary" onClick={() => location.reload()}>
            Reload
          </button>
          <Link className="btn btn-quiet" to="/">
            All topics
          </Link>
        </div>
      </div>
    )
  }
}
