export type Difficulty = 'easy' | 'normal' | 'advanced'
export type MathItem = 'apple' | 'balloon' | 'carrot' | 'star' | 'coin'

const basic = ['add', 'subtract', 'count', 'compare', 'recognize'] as const
const advanced = ['missingAdd', 'missingSubtract', 'chain', 'split', 'pattern'] as const
export type MathKind = (typeof basic)[number] | (typeof advanced)[number]

export interface MathVisual {
  start: number
  changes: number[]
  target?: number
  other?: number
  askLarger?: boolean
  sequence?: number[]
}

export interface Exercise {
  key: string
  difficulty: Difficulty
  kind: MathKind
  visual: MathVisual
  answer: number
}

export interface MathProblem extends Exercise {
  options: number[]
  item: MathItem
  prompt: string
  speech: string
  hint: string
  success: string
  equation: string
}

export const limits = { easy: 5, normal: 12, advanced: 20 }
const curriculum = { easy: basic, normal: basic, advanced }

// Enumerating the small, bounded number space lets us exclude recent facts
// without a retry loop, even with a constant random source in a replay.
function buildLesson(difficulty: Difficulty, kind: MathKind) {
  const limit = limits[difficulty]
  const exercises: Exercise[] = []

  function include(visual: MathVisual, answer: number) {
    const { start, changes, other, askLarger, sequence } = visual
    const operands = sequence ?? (other === undefined ? [start, ...changes] : [start, other, askLarger])
    const key = [difficulty, kind, ...operands].join(':')
    exercises.push({ key, difficulty, kind, visual, answer })
  }

  for (let start = 1; start <= limit; start++) {
    if (kind === 'count' || kind === 'recognize') {
      include({ start, changes: [] }, start)
      continue
    }

    if (kind === 'pattern') {
      const stepLimit = difficulty === 'advanced' ? 3 : 2
      for (let step = -stepLimit; step <= stepLimit; step++) {
        if (step === 0) continue
        const answer = start + 3 * step
        if (answer < 1 || answer > limit) continue
        const sequence = [start, start + step, start + 2 * step]
        include({ start, changes: [], sequence }, answer)
      }
      continue
    }

    if (kind === 'chain') {
      const changeLimit = difficulty === 'advanced' ? 5 : 3
      for (let first = -changeLimit; first <= changeLimit; first++) {
        if (first === 0) continue
        const middle = start + first
        if (middle < 1 || middle > limit) continue
        for (let amount = 1; amount <= changeLimit; amount++) {
          const second = first > 0 ? -amount : amount
          const answer = middle + second
          if (answer >= 0 && answer <= limit) include({ start, changes: [first, second] }, answer)
        }
      }
      continue
    }

    for (let amount = 1; amount <= limit; amount++) {
      switch (kind) {
        case 'compare':
          if (amount !== start) {
            include({ start, changes: [], other: amount, askLarger: true }, Math.max(start, amount))
            include({ start, changes: [], other: amount, askLarger: false }, Math.min(start, amount))
          }
          break
        case 'add':
          if (start + amount <= limit) include({ start, changes: [amount] }, start + amount)
          break
        case 'subtract':
          if (amount <= start) include({ start, changes: [-amount] }, start - amount)
          break
        case 'missingAdd':
          if (start + amount <= limit) include({ start, changes: [amount], target: start + amount }, amount)
          break
        case 'missingSubtract':
        case 'split':
          // In a split both parts must be visible, so each has at least one item.
          if (amount < start || (kind === 'missingSubtract' && amount === start)) {
            include({ start, changes: [-amount], target: start - amount }, amount)
          }
          break
      }
    }
  }
  return { kind, exercises }
}

export const exercisesByKey = new Map<string, Exercise>()

function buildCourse(difficulty: Difficulty) {
  return curriculum[difficulty].map(kind => {
    const lesson = buildLesson(difficulty, kind)
    for (const exercise of lesson.exercises) exercisesByKey.set(exercise.key, exercise)
    return lesson
  })
}

export const courses = {
  easy: buildCourse('easy'),
  normal: buildCourse('normal'),
  advanced: buildCourse('advanced'),
}
