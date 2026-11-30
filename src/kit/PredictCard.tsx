import { AnimatePresence, motion } from 'framer-motion'
import { useState, type ReactNode } from 'react'
import { RichText } from './Tour'

export interface PredictOption {
  id: string
  label: string
}

interface Props {
  question: string
  options: PredictOption[]
  answer: string
  /** Shown after reveal. One or two sentences. */
  explanation: ReactNode
  /** Run the experiment. The verdict appears when this resolves. */
  onReveal?: () => void | Promise<void>
  onReset?: () => void
}

type Phase = 'choose' | 'running' | 'revealed'

/** Predict-then-reveal: commit to an answer before the sim shows you. */
export function PredictCard({ question, options, answer, explanation, onReveal, onReset }: Props) {
  const [choice, setChoice] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('choose')
  const correct = choice === answer

  const reveal = async () => {
    setPhase('running')
    await onReveal?.()
    setPhase('revealed')
  }
  const again = () => {
    setChoice(null)
    setPhase('choose')
    onReset?.()
  }

  return (
    <div className="predict" role="region" aria-label="Predict then reveal">
      <span className="eyebrow">Predict</span>
      <p className="predict-q">
        <RichText text={question} />
      </p>
      <div className="predict-options" role="radiogroup">
        {options.map((o) => {
          const picked = choice === o.id
          const state =
            phase === 'revealed' ? (o.id === answer ? 'is-correct' : picked ? 'is-wrong' : 'is-faded') : picked ? 'is-picked' : ''
          return (
            <button
              key={o.id}
              role="radio"
              aria-checked={picked}
              className={`predict-option ${state}`}
              disabled={phase !== 'choose'}
              onClick={() => setChoice(o.id)}
            >
              <RichText text={o.label} />
            </button>
          )
        })}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {phase === 'revealed' ? (
          <motion.div
            key="verdict"
            className="predict-verdict"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
          >
            <strong className={correct ? 'good' : 'bad'}>{correct ? 'Right.' : 'Not quite.'}</strong> {explanation}
            <button className="btn btn-quiet predict-again" onClick={again}>
              Try again
            </button>
          </motion.div>
        ) : (
          <motion.button
            key="reveal"
            className="btn btn-primary"
            disabled={!choice || phase === 'running'}
            onClick={reveal}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {phase === 'running' ? 'Watching…' : 'Reveal'}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
