export type Subject =
  | 'Signals'
  | 'Mechanics'
  | 'Circuits'
  | 'Controls'
  | 'PDEs'
  | 'Vector calculus'
  | 'Linear algebra'

export interface ModuleMeta {
  id: string
  title: string
  /** One line, shown on the landing card. */
  tagline: string
  subjects: Subject[]
  /** Optional Cornell course tags. Hidden unless the user switches them on. */
  courses?: string[]
  phase: 1 | 2 | 3 | 4 | 5
  live: boolean
}

export const SUBJECTS: Subject[] = [
  'Signals',
  'Mechanics',
  'Circuits',
  'Controls',
  'PDEs',
  'Vector calculus',
  'Linear algebra',
]

export const MODULES: ModuleMeta[] = [
  {
    id: 'fourier',
    title: 'Fourier',
    tagline: 'Build any wave from sines, then watch it become a spectrum.',
    subjects: ['Signals', 'PDEs'],
    courses: ['MATH 2930', 'ECE 2200'],
    phase: 1,
    live: true,
  },
  {
    id: 'inertia',
    title: 'Inertia',
    tagline: 'Why a hoop loses the race, and how a skater spins up.',
    subjects: ['Mechanics'],
    courses: ['PHYS 1112', 'MAE 2030'],
    phase: 1,
    live: true,
  },
  {
    id: 'phasors',
    title: 'Phasors & AC',
    tagline: 'Rotating arrows that make R, L and C behave.',
    subjects: ['Circuits', 'Signals'],
    courses: ['ECE 2100'],
    phase: 2,
    live: true,
  },
  {
    id: 'convolution',
    title: 'Convolution',
    tagline: 'Flip, slide, multiply, add. See the integral happen.',
    subjects: ['Signals'],
    courses: ['ECE 2100', 'ECE 2200'],
    phase: 2,
    live: true,
  },
  {
    id: 'pid',
    title: 'PID tuning',
    tagline: 'Three gains between wobbling and holding steady.',
    subjects: ['Controls'],
    courses: ['MAE 3260'],
    phase: 2,
    live: true,
  },
  {
    id: 'heat',
    title: 'Heat equation',
    tagline: 'Draw a temperature, watch sharp corners melt first.',
    subjects: ['PDEs', 'Signals'],
    courses: ['MATH 2930'],
    phase: 3,
    live: false,
  },
  {
    id: 'linear-algebra',
    title: 'Linear maps',
    tagline: 'Drag the basis vectors and the whole plane follows.',
    subjects: ['Linear algebra'],
    courses: ['MATH 2940'],
    phase: 3,
    live: false,
  },
  {
    id: 'line-surface',
    title: 'Line & surface integrals',
    tagline: 'Work along a path, flux through a surface.',
    subjects: ['Vector calculus'],
    courses: ['MATH 1920'],
    phase: 4,
    live: false,
  },
  {
    id: 'theorems',
    title: 'Green, Stokes, Divergence',
    tagline: 'Inside cancels out. Only the boundary is left.',
    subjects: ['Vector calculus'],
    courses: ['MATH 1920'],
    phase: 4,
    live: false,
  },
  {
    id: 'gyroscope',
    title: 'Gyroscopic precession',
    tagline: 'Why a spinning wheel refuses to fall.',
    subjects: ['Mechanics'],
    courses: ['MAE 2030'],
    phase: 5,
    live: false,
  },
  {
    id: 'rotating-frames',
    title: 'Rotating frames',
    tagline: 'Throw a ball on a carousel. Who says it curved?',
    subjects: ['Mechanics'],
    courses: ['MAE 2030'],
    phase: 5,
    live: false,
  },
]

export const moduleById = (id: string) => MODULES.find((m) => m.id === id)
