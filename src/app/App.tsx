import { MotionConfig } from 'framer-motion'
import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useStoredState } from '../lib/hooks'
import { Home } from '../pages/Home'
import { ModulePage } from '../pages/ModulePage'
import { ErrorBoundary } from './ErrorBoundary'
import { CourseTagsCtx } from './prefs'

// Sims are code-split so the landing page never pays for KaTeX-heavy or 3D bundles.
const SpringDemo = lazy(() => import('../demo/SpringDemo').then((m) => ({ default: m.SpringDemo })))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    // Braces matter: Chrome's scrollTo now returns a Promise, and returning it
    // from an effect makes React call it as a cleanup on the next navigation.
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function Nav() {
  return (
    <nav className="nav">
      <div className="nav-inner container">
        <Link to="/" className="wordmark">
          Intuition
        </Link>
        <div className="nav-links">
          <NavLink to="/" end>
            Topics
          </NavLink>
          <NavLink to="/kit">Kit</NavLink>
        </div>
      </div>
    </nav>
  )
}

export function App() {
  const courseTags = useStoredState('intuition.courseTags', false)
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '')

  return (
    <MotionConfig reducedMotion="user">
      <CourseTagsCtx.Provider value={courseTags}>
        {/* Navigations must be urgent updates: a sim that re-renders every frame would
            otherwise keep interrupting a transition and taps on tabs/links would never commit. */}
        <BrowserRouter basename={basename} useTransitions={false}>
          <ScrollToTop />
          <Nav />
          <main>
            <ErrorBoundary>
            <Suspense fallback={<div className="loading" aria-busy="true" />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/kit" element={<SpringDemo />} />
                <Route path="/m/:id" element={<ModulePage />} />
                <Route path="*" element={<ModulePage />} />
              </Routes>
            </Suspense>
            </ErrorBoundary>
          </main>
          <footer className="footer container">
            <span>Intuition. Hand-written physics, open source.</span>
            <span className="muted">Built for engineering students.</span>
          </footer>
        </BrowserRouter>
      </CourseTagsCtx.Provider>
    </MotionConfig>
  )
}
