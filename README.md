# Intuition

Interactive visualisations of the ideas engineering students find hardest. Drag it, slide it, watch the maths move.

**Stack:** Vite · React 19 · TypeScript · KaTeX · Framer Motion · Three.js via @react-three/fiber (3D modules) · Canvas/SVG (2D) · Web Audio. All physics is hand-written (RK4 and symplectic integrators), with no physics engine. Maths is unit-tested with Vitest.

## Modules

| Module | Sims |
| --- | --- |
| Fourier | Build a wave (Gibbs), Epicycles, Spectrum (FFT + audio), Series → transform |
| Inertia | Push (F = ma), Rod (I = Σmr², L = Iω), Ramp race, Skater |
| Phasors & AC | R / L / C / RLC phasors, impedance triangle |
| Convolution | Flip-and-slide with overlap area |
| PID tuning | Live hovering drone, predicted step response metrics |
| Heat equation | Draw a temperature, decaying Fourier modes |
| Linear maps | Draggable basis, det, eigenvectors, rows vs columns |
| Line & surface integrals | Work along a path (conservative toggle), Flux through a surface (3D) |
| Green, Stokes, Divergence | 2D Green with paddle wheels; 3D Stokes and Divergence with LHS = RHS |
| Gyroscope | Full heavy-top equations: precession, nutation, falling |
| Rotating frames | Carousel throw, inertial vs rotating view, Coriolis and centrifugal |

Every moving sim has Play / Restart and a **Live / Set up** switch: Live applies changes to the running
sim; Set up rewinds to t = 0 on every edit so you can set initial conditions, then press Play.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173/engviz/
npm test           # maths unit tests
npm run build      # typecheck + production build into dist/
```

Every push to `main` runs the tests, builds, and deploys to GitHub Pages (`.github/workflows/deploy.yml`).
One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Structure

```
src/
  lib/math/        integrators (RK4, velocity Verlet, symplectic Euler), FFT, helpers + tests
  lib/hooks/       fixed-timestep sim loop, media queries, element size, stored state
  kit/             shared component kit (see below)
  modules/         registry (titles, subject + Cornell course tags, phase) and landing glyphs
  demo/            SpringDemo: the kit preview at /kit
  pages/           landing page, module holding pages
  styles/          design tokens (light/dark) and component styles
```

## The kit

Every sim is built from the same parts so they behave identically:

| Part | What it does |
| --- | --- |
| `useSim(specs, terms)` | Declares parameters once (range, unit, colour, linked equation term, `advanced`). Gives `values`, `set`, spring-animated `animateTo`, `reset`, active term, tour focus and mode. |
| `SimLayout` | Page shell: header with subject/course tags, equation card, stage, readouts, and a rail with Tour · Predict · Explore and the controls. Shows at most 4 controls; `advanced` ones go behind **More**. On narrow screens the stage pins under the nav with the controls directly beneath it. |
| `EquationCard` | KaTeX with a `\term{id}{…}` macro. Terms take their colour from the matching control, lift while that control is in use, and pulse when its value changes. |
| `Slider` / `ParamSlider` | A native range input (keyboard and screen readers work) under a custom, colour-matched, spring-animated track. |
| `Tour` | 3–5 steps; each animates parameters with springs, points at a control, and explains it in one sentence (inline `$TeX$` allowed). Skippable at any point. |
| `PredictCard` | Commit to an answer, run the experiment, then see the verdict. |
| `Plot` | DPR-aware canvas plot that reads theme colours from CSS variables. |
| `Segmented`, `Toggle`, `More`, `Readout`, `Chip` | Small UI pieces. |

### Colour

The UI uses **one** accent (`--accent`). Equation terms use a separate semantic palette (`--term-1…6`) that never appears in chrome, so a symbol, its slider and the object it controls always share a colour.

### Motion

UI motion uses Framer Motion springs. `MotionConfig reducedMotion="user"` plus a CSS override honour `prefers-reduced-motion`; tour parameter animations jump straight to their targets in that mode.

### Physics loop

`useSimLoop` advances physics in fixed substeps (default 1/240 s) independent of refresh rate, renders once per frame, pauses in background tabs, and caps catch-up after a stall.
