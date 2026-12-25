import { useEffect, useState, type CSSProperties } from 'react'
import { Eye, Lightbulb, Volume2 } from 'lucide-react'
import { itemArt } from '../../game/assets/assetManifest'
import type { MathProblem } from '../../game/math'
import './MathChallenge.css'

interface MathChallengeProps {
  problem: MathProblem
  attempts: number
  voiceAvailable: boolean
  onAnswer: (answer: number) => void
  onHint: () => void
  onReplay: () => void
}

interface PicturesProps {
  src: string
  count: number
  capacity?: number
  columns?: number
  countAlong?: boolean
  markAfter?: number
}

// Reserve each object's place throughout the animation so a child can track it.
function Pictures({ src, count, capacity = count, columns, countAlong, markAfter }: PicturesProps) {
  const width = Math.max(1, columns ?? (capacity > 5 ? Math.ceil(capacity / 2) : capacity))
  const grid = {
    '--math-columns': width,
    '--math-rows': Math.max(1, Math.ceil(capacity / width)),
  } as CSSProperties

  return (
    <span className="math-pictures" style={grid} aria-hidden="true">
      {Array.from({ length: capacity }, (_, index) => (
        <span key={index} className="math-picture" data-visible={index < count}
          data-marked={markAfter !== undefined && index >= markAfter}>
          <img src={src} alt="" draggable={false} />
          {countAlong && index + 1 === count && <b>{count}</b>}
        </span>
      ))}
      {count === 0 && <span className="math-empty" />}
    </span>
  )
}

function stepsFor({ kind, visual }: MathProblem, demo: boolean) {
  const { start, changes, sequence, target, other } = visual
  if (sequence) {
    const groups = sequence.length + Number(demo)
    return Array.from({ length: groups }, (_, i) => ({ value: i + 1, duration: demo ? 800 : 400 }))
  }

  // For a split, set aside the known part before counting out the rest.
  if (kind === 'split' && demo && target !== undefined) {
    return Array.from({ length: start - target + 1 }, (_, i) => ({ value: target + i, duration: i ? 430 : 1000 }))
  }
  if (!changes.length || (target !== undefined && !demo)) {
    const length = Math.max(start, target ?? other ?? 0)
    return Array.from({ length }, (_, i) => ({ value: i + 1, duration: demo ? 430 : 180 }))
  }

  let value = start
  const steps = [{ value, duration: 0 }]
  for (const change of changes) {
    // Hold the original and each intermediate group before starting the next action.
    steps[steps.length - 1].duration = demo ? 1200 : 900
    for (let i = 0; i < Math.abs(change); i++) {
      value += Math.sign(change)
      steps.push({ value, duration: demo ? 480 : 280 })
    }
  }
  return steps
}

function Demonstration({ problem, demo }: { problem: MathProblem; demo: boolean }) {
  const { start, sequence, other, target, changes } = problem.visual
  const src = itemArt[problem.item]
  const steps = stepsFor(problem, demo)
  const last = steps.length - 1
  const [index, setIndex] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? last : 0)
  const { value, duration } = steps[index]
  const reveal = demo && index === last

  useEffect(() => {
    if (index === last) return
    const timer = window.setTimeout(() => setIndex(index + 1), duration)
    return () => window.clearTimeout(timer)
  }, [duration, index, last])

  if (sequence) {
    return (
      <div className="math-pattern">
        {[...sequence, problem.answer].map((amount, i) => (
          <div key={i} className="math-pattern-group" data-missing={i === sequence.length}>
            {i < value ? (
              <>
                <Pictures src={src} count={amount} columns={Math.min(3, amount)} />
                <b>{amount}</b>
              </>
            ) : i === sequence.length && <strong>?</strong>}
          </div>
        ))}
      </div>
    )
  }

  const paired = target ?? other
  const split = problem.kind === 'split' && target !== undefined
  const changing = demo && target !== undefined && !split
  // A split partitions one collection. Comparisons and missing-number
  // questions instead show two independent groups or before/after states.
  let first = changing ? start : Math.min(start, value)
  let second = changing ? value : Math.min(paired ?? 0, value)
  if (split) {
    first = Math.min(target, value)
    second = value - first
  }
  const columns = split ? Math.max(target, problem.answer) : Math.max(start, paired ?? 0)
  const [before, after] = problem.equation.split('?')
  return (
    <>
      {changes.length > 0 && (
        <div className="math-equation">
          {before}<strong>{reveal ? problem.answer : '?'}</strong>{after}
        </div>
      )}
      {paired !== undefined ? (
        <div className="math-pair">
          {[first, second].map((amount, row) => (
            <div key={row} className="math-pair-row" data-highlight={reveal && other !== undefined && amount === problem.answer}>
              <b>{split && row === 1 && !demo ? '?' : amount}</b>
              <Pictures src={src} columns={columns} capacity={columns}
                count={amount} markAfter={demo && !split ? Math.min(first, second) : undefined} />
            </div>
          ))}
        </div>
      ) : (
        <Pictures src={src} count={value} capacity={Math.max(...steps.map(step => step.value))} countAlong={demo} />
      )}
    </>
  )
}

export function MathChallenge({ problem, attempts, voiceAvailable, onAnswer, onHint, onReplay }: MathChallengeProps) {
  const question = problem.key + '/' + attempts
  const [playback, setPlayback] = useState({ question: '', id: 0, demo: false })
  const demo = playback.question === question ? playback.demo : attempts > 0
  const replayLabel = voiceAvailable ? '再听一次' : '再看一次'

  function play(showHint: boolean) {
    setPlayback({ question, id: playback.id + 1, demo: showHint })
    if (showHint) onHint()
    else onReplay()
  }

  return (
    <section className="math-challenge" aria-label="数学挑战">
      <header className="math-top">
        <button type="button" aria-label={replayLabel} className="math-control math-listen" onClick={() => play(false)}>
          {voiceAvailable ? <Volume2 aria-hidden="true" /> : <Eye aria-hidden="true" />}<span>{voiceAvailable ? '再听' : '再看'}</span>
        </button>
        <div>
          <h2>{problem.prompt}</h2>
          {attempts > 0 && <p role="status">一起数一数吧！</p>}
        </div>
        <button type="button" aria-label="看演示" className="math-control math-hint" onClick={() => play(true)}>
          <Lightbulb aria-hidden="true" /><span>演示</span>
        </button>
      </header>
      <div className="math-stage" role="img" aria-label={demo ? problem.hint : problem.speech}>
        <Demonstration key={question + '/' + playback.id} problem={problem} demo={demo} />
      </div>
      <div className="math-options" role="group" aria-label="选一个答案">
        {problem.options.map(option => (
          <button key={option} type="button" className="math-answer" data-answer={option}
            aria-label={'答案 ' + option} onClick={() => onAnswer(option)}>
            <b>{option}</b>
            <Pictures src={itemArt[problem.item]} count={option} />
          </button>
        ))}
      </div>
    </section>
  )
}
