import { describe, expect, it } from 'vitest'
import { generateProblem, isMathProblem, type MathProblem } from '../../src/game/math'

const difficulties = ['easy', 'normal', 'advanced'] as const
const basic = ['add', 'subtract', 'count', 'compare', 'recognize']
const advanced = ['missingAdd', 'missingSubtract', 'chain', 'split', 'pattern']
const names = { apple: '苹果', balloon: '气球', carrot: '胡萝卜', star: '星星', coin: '金币' }

function makeRandom(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

function checkVisual({ visual, kind, answer, options, speech }: MathProblem, limit: number) {
  const { start, changes, other, askLarger, target, sequence } = visual
  expect(start).toBeGreaterThan(0)
  expect(start).toBeLessThanOrEqual(limit)
  let current = start
  for (const change of changes) {
    current += change
    expect(current).toBeGreaterThanOrEqual(0)
    expect(current).toBeLessThanOrEqual(limit)
  }

  switch (kind) {
    case 'add':
    case 'subtract':
      expect(changes).toHaveLength(1)
      expect(Math.sign(changes[0])).toBe(kind === 'add' ? 1 : -1)
      expect(answer).toBe(current)
      expect(speech).toContain(String(Math.abs(changes[0])))
      break
    case 'chain':
      expect(changes).toHaveLength(2)
      expect(changes[0] * changes[1]).toBeLessThan(0)
      expect(answer).toBe(current)
      break
    case 'recognize':
    case 'count':
      expect(changes).toEqual([])
      expect(answer).toBe(start)
      if (kind === 'recognize') expect(speech).toContain(String(start))
      break
    case 'compare':
      expect(other).not.toBe(start)
      expect(options).toEqual(expect.arrayContaining([start, other]))
      expect(answer).toBe(askLarger ? Math.max(start, other!) : Math.min(start, other!))
      expect(speech).toContain(askLarger ? '多' : '少')
      break
    case 'missingAdd':
    case 'missingSubtract':
    case 'split':
      expect(changes).toEqual([kind === 'missingAdd' ? answer : -answer])
      expect(target).toBe(current)
      if (kind === 'split') expect(target).toBeGreaterThan(0)
      expect(speech).toContain(String(target))
      break
    case 'pattern': {
      expect(sequence).toHaveLength(3)
      const step = sequence![1] - start
      expect([1, 2, 3]).toContain(Math.abs(step))
      expect(sequence).toEqual([start, start + step, start + 2 * step])
      expect(answer).toBe(start + 3 * step)
      break
    }
  }
}

describe('preschool math', () => {
  it.each(difficulties)('keeps randomized %s pictures, narration, answers and choices consistent', difficulty => {
    const random = makeRandom(187)
    const limit = difficulty === 'easy' ? 5 : difficulty === 'normal' ? 12 : 20
    const positions = new Set<number>()
    let history: string[] = []
    for (let turn = 0; turn < 200; turn++) {
      const problem = generateProblem(difficulty, history, random)
      const { key, answer, options, speech, item, hint, success } = problem
      expect(problem.difficulty).toBe(difficulty)
      expect(history).not.toContain(key)
      expect(options).toHaveLength(3)
      expect(new Set(options).size).toBe(3)
      expect(options.every(n => Number.isInteger(n) && n >= 0 && n <= limit)).toBe(true)
      expect(options).toContain(answer)
      positions.add(options.indexOf(answer))
      expect(speech).toContain(names[item])
      expect(hint).toContain(String(answer))
      expect(success).toContain(String(answer))
      checkVisual(problem, limit)
      expect(isMathProblem(JSON.parse(JSON.stringify(problem)))).toBe(true)
      history = [...history, key].slice(-10)
    }
    expect(positions.size).toBe(3)
  })

  it.each(difficulties)('continues %s from the last key with bounded history and a constant RNG', difficulty => {
    const kinds = difficulty === 'advanced' ? advanced : basic
    let history: string[] = []
    for (let turn = 0; turn < 30; turn++) {
      const problem = generateProblem(difficulty, history, () => 0)
      expect(problem.kind).toBe(kinds[turn % kinds.length])
      expect(history).not.toContain(problem.key)
      expect(generateProblem(difficulty, history.slice(-1), () => 0).kind).toBe(problem.kind)
      history = [...history, problem.key].slice(-8)
    }
  })

  it.each(['easy', 'normal'] as const)('supports the upper limit and taking everything away on %s', difficulty => {
    const highest = () => 1 - Number.EPSILON
    const limit = difficulty === 'easy' ? 5 : 12
    const add = generateProblem(difficulty, [], highest)
    expect(add.answer).toBe(limit)
    const subtract = generateProblem(difficulty, [add.key], highest)
    expect(subtract.visual).toEqual({ start: limit, changes: [-limit] })
    expect(subtract.answer).toBe(0)
    expect(subtract.options).toContain(0)
    expect(subtract.hint).toContain('0')
    if (difficulty === 'normal') expect(subtract.item).toBe('coin')
    const count = generateProblem(difficulty, [subtract.key], highest)
    expect(count.answer).toBe(limit)
    expect(generateProblem(difficulty, [subtract.key], () => 0).answer).toBe(1)
  })

  it('uses values above ten and larger steps in the advanced course', () => {
    const random = makeRandom(2026)
    let history: string[] = []
    const problems = Array.from({ length: 300 }, () => {
      const problem = generateProblem('advanced', history, random)
      history = [...history, problem.key].slice(-10)
      return problem
    })

    expect(problems.some(problem => problem.answer > 10)).toBe(true)
    expect(problems.some(problem => problem.kind === 'chain' && problem.visual.changes.some(change => Math.abs(change) > 3))).toBe(true)
    expect(problems.some(problem => problem.kind === 'pattern' && Math.abs(problem.visual.sequence![1] - problem.visual.sequence![0]) === 3)).toBe(true)
    for (const problem of problems) checkVisual(problem, 20)
  })

  it('extends the normal course through twelve', () => {
    const random = makeRandom(1200)
    let history: string[] = []
    const problems = Array.from({ length: 100 }, () => {
      const problem = generateProblem('normal', history, random)
      history = [...history, problem.key].slice(-10)
      return problem
    })

    expect(problems.some(problem => problem.answer > 10)).toBe(true)
    for (const problem of problems) checkVisual(problem, 12)
  })

  it('rejects inconsistent saved exercises and keeps generated arrays independent', () => {
    const problem = generateProblem('easy', [], () => 0)
    const other = generateProblem('easy', [], () => 0)
    const wrong = problem.options.find(n => n !== problem.answer)
    for (const changed of [
      { key: '' }, { difficulty: 'normal' }, { kind: 'subtract' }, { answer: wrong },
      { options: [1, 2, 2] }, { options: [1, 3, 4] }, { options: [2, 3, 6] },
      { options: [2, 3, null] }, { options: [1.5, 2, 3] }, { item: 'unknown' },
      { visual: null }, { visual: { ...problem.visual, start: 2 } },
      { speech: '一共有多少颗星星？' }, { equation: '1 + 2 = ?' },
    ]) {
      expect(isMathProblem({ ...problem, ...changed })).toBe(false)
    }
    problem.visual.changes[0] = -10
    problem.options.length = 0
    expect(generateProblem('easy', [], () => 0)).toEqual(other)
    expect(isMathProblem(other)).toBe(true)
    expect(isMathProblem(null)).toBe(false)
  })
})
