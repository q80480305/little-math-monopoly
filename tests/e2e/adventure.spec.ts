import { expect, test } from '@playwright/test'
import { createGame, isGameState } from '../../src/game/engine'
import { generateProblem } from '../../src/game/math'

test('adventure scenes require a math answer before the child can pass', async ({ page }) => {
  await page.goto('/')
  const game = createGame({ mode: 'family', difficulty: 'easy', laps: 1, characters: ['rabbit', 'bear'] }, 123)
  game.phase = 'MATH_CHALLENGE'
  game.players[0].position = 3
  game.roll = 3
  game.steps = 3
  game.problem = generateProblem('easy', [], () => 0)
  game.recentKeys = [game.problem.key]
  expect(isGameState(game)).toBe(true)
  await page.evaluate(save => localStorage.setItem('little-math.game.v1', JSON.stringify(save)), game)
  await page.reload()
  await page.getByTestId('resume').click()

  await expect(page.getByTestId('adventure-scene')).toContainText('彩虹桥冒险')
  await expect(page.getByRole('button', { name: '答案 ' + game.problem.answer })).toBeVisible()
  await page.getByRole('button', { name: '答案 ' + game.problem.answer }).click()
  await expect(page.locator('[data-kind="lucky"]')).toBeVisible()
})
