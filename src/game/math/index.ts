import { describe, items } from './mathLanguage'
import {
  courses, exercisesByKey, limits,
  type Difficulty, type Exercise, type MathItem, type MathProblem, type MathVisual,
} from './mathQuestionBank'

export type { Difficulty, MathItem, MathKind, MathProblem, MathVisual } from './mathQuestionBank'

const itemNames = Object.keys(items) as MathItem[]

function pick<T>(values: readonly T[], random: () => number): T {
  const index = Math.floor(random() * values.length)
  return values[Math.min(index, values.length - 1)]
}

function minimumOption({ kind }: Exercise) {
  return kind === 'subtract' || kind === 'chain' ? 0 : 1
}

function makeOptions(exercise: Exercise, random: () => number) {
  const { answer, difficulty, visual } = exercise
  const nearby = [answer - 2, answer - 1, answer + 1, answer + 2]
    .filter(value => value >= minimumOption(exercise) && value <= limits[difficulty])
  // For a comparison, include both groups among the choices.
  const first = visual.other === undefined
    ? pick(nearby, random)
    : visual.other === answer ? visual.start : visual.other
  const second = pick(nearby.filter(value => value !== first), random)
  const options = random() < 0.5 ? [first, second] : [second, first]
  options.splice(pick([0, 1, 2], random), 0, answer)
  return options
}

export function generateProblem(
  difficulty: Difficulty,
  recentKeys: readonly string[] = [],
  random: () => number = Math.random,
): MathProblem {
  const course = courses[difficulty]
  const previous = exercisesByKey.get(recentKeys.at(-1) ?? '')
  const last = previous?.difficulty === difficulty ? course.findIndex(lesson => lesson.kind === previous.kind) : -1
  const { exercises } = course[(last + 1) % course.length]
  const recent = new Set(recentKeys.slice(-10))
  const fresh = exercises.filter(exercise => !recent.has(exercise.key))
  const exercise = pick(fresh.length ? fresh : exercises, random)
  const item = difficulty === 'normal' && exercise.kind === 'subtract' ? 'coin' : pick(itemNames, random)
  return {
    ...exercise,
    visual: structuredClone(exercise.visual),
    item,
    options: makeOptions(exercise, random),
    ...describe(exercise, item),
  }
}

function sameNumbers(value: unknown, expected: number[]) {
  return Array.isArray(value) && value.length === expected.length && expected.every((n, i) => value[i] === n)
}

function matchesVisual(value: unknown, expected: MathVisual) {
  if (!value || typeof value !== 'object') return false
  const visual = value as Partial<MathVisual>
  return visual.start === expected.start
    && sameNumbers(visual.changes, expected.changes)
    && visual.other === expected.other && visual.askLarger === expected.askLarger
    && visual.target === expected.target
    && (expected.sequence ? sameNumbers(visual.sequence, expected.sequence) : visual.sequence === undefined)
}

// Look up the saved fact before accepting any quantities, wording or answer.
export function isMathProblem(value: unknown): value is MathProblem {
  if (!value || typeof value !== 'object') return false
  const problem = value as Partial<MathProblem>
  const { key, item, options } = problem
  if (typeof key !== 'string' || typeof item !== 'string' || !Object.hasOwn(items, item)) return false
  const exercise = exercisesByKey.get(key)
  if (!exercise || problem.difficulty !== exercise.difficulty || problem.kind !== exercise.kind
    || problem.answer !== exercise.answer || !matchesVisual(problem.visual, exercise.visual)) return false
  if (!Array.isArray(options) || options.length !== 3 || new Set(options).size !== 3
    || !options.includes(exercise.answer)) return false
  for (const option of options) {
    if (!Number.isInteger(option) || option < minimumOption(exercise) || option > limits[exercise.difficulty]) return false
  }
  const expected = describe(exercise, item)
  return problem.prompt === expected.prompt && problem.speech === expected.speech
    && problem.equation === expected.equation && problem.hint === expected.hint && problem.success === expected.success
}
