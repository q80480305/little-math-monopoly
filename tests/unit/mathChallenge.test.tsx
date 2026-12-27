import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { MathChallenge } from '../../src/components/MathChallenge/MathChallenge'
import { generateProblem } from '../../src/game/math'

afterEach(() => { vi.unstubAllGlobals() })

it('shows arithmetic answer choices as numbers without picture clues', () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
  const problem = generateProblem('easy', [], () => 0.5)
  const html = renderToStaticMarkup(
    <MathChallenge problem={problem} attempts={0} voiceAvailable onAnswer={vi.fn()} onHint={vi.fn()} onReplay={vi.fn()} />,
  )
  const optionMarkup = html.split('class="math-options"')[1].split('</div>')[0]
  const options = optionMarkup.split('</button>').filter(option => option.includes('class="math-answer"'))
  expect(options).toHaveLength(3)
  for (const [index, option] of options.entries()) {
    expect(option).toContain('<b>' + problem.options[index] + '</b>')
    expect(option).not.toContain('math-pictures')
    expect(option).not.toContain('<img')
  }
})

it.each([
  { kind: 'compare', difficulty: 'normal', previous: 'normal:count:1', attempts: 0 },
  { kind: 'split', difficulty: 'advanced', previous: 'advanced:chain:1:1:-1', attempts: 1 },
  { kind: 'missingSubtract', difficulty: 'advanced', previous: 'advanced:missingAdd:1:1', attempts: 0 },
] as const)('labels visible pictures on the first animated frame of $kind', ({ kind, difficulty, previous, attempts }) => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
  const problem = generateProblem(difficulty, [previous], () => 0.999)
  expect(problem.kind).toBe(kind)
  const html = renderToStaticMarkup(
    <MathChallenge problem={problem} attempts={attempts} voiceAvailable onAnswer={vi.fn()} onHint={vi.fn()} onReplay={vi.fn()} />,
  )
  const rows = html.match(/<div class="math-pair-row".*?<\/div>/g) ?? []
  expect(rows).toHaveLength(2)
  for (const row of rows) {
    const visible = row.match(/data-visible="true"/g)?.length ?? 0
    expect(row).toContain(`<b>${visible}</b>`)
  }
})

it.each([0, 1])('partitions the original set into two groups on the final split frame, attempts=%d', attempts => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
  const problem = generateProblem('advanced', ['advanced:chain:1:1:-1'], () => 0.999)
  expect(problem.equation).toBe('1 + ? = 20')
  const html = renderToStaticMarkup(
    <MathChallenge problem={problem} attempts={attempts} voiceAvailable={false} onAnswer={vi.fn()} onHint={vi.fn()} onReplay={vi.fn()} />,
  )
  const rows = html.match(/<div class="math-pair-row".*?<\/div>/g) ?? []
  expect(rows.map(row => row.match(/data-visible="true"/g)?.length)).toEqual([1, 19])
  expect(rows[0]).toContain('<b>1</b>')
  expect(rows[1]).toContain(attempts ? '<b>19</b>' : '<b>?</b>')
})
