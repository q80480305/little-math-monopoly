import { expect, test, type Page } from '@playwright/test'
import type { Character, GameState, Phase, PlayerId } from '../../src/game/engine'
import type { Difficulty } from '../../src/game/math'

async function savedGame(page: Page): Promise<GameState> {
  return page.evaluate(() => {
    const save = localStorage.getItem('little-math.game.v1')
    if (!save) throw new Error('Expected a saved game')
    return JSON.parse(save)
  })
}

async function start(page: Page, difficulty: Difficulty, first: Character, second?: Character) {
  // A fixed seed keeps the dice and exercises reproducible through real UI actions.
  await page.addInitScript(() => { Math.random = () => 0 })
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') })
  await page.goto('/')
  await page.getByTestId(second ? 'family' : 'start').click()
  await page.getByTestId('character-' + first).click()
  if (second) await page.getByTestId('character-' + second).click()
  await page.getByTestId('difficulty-' + difficulty).click()
  await expect(page.getByTestId('board').locator('[data-tile]')).toHaveCount(24)
  await expect(page.getByTestId('roll')).toBeEnabled()
  await page.clock.pauseAt(new Date('2026-01-01T10:01:00Z'))
  expect((await savedGame(page)).config).toMatchObject({ difficulty, mode: second ? 'family' : 'solo' })
}

// Each jump fires pending timers once. Let React commit each hop before advancing again.
async function advanceTo(page: Page, expected: Partial<GameState>) {
  await expect.poll(async () => {
    await page.clock.fastForward(30_000)
    return savedGame(page)
  }, { intervals: [20] }).toMatchObject(expected)
}

async function rollTo(page: Page, position: number, phase: Phase, active: PlayerId = 0) {
  for (let attempt = 0; attempt < 150; attempt++) {
    const state = await savedGame(page)
    if (state.phase === phase && state.active === active && state.players[active].position === position) return
    if (state.phase === 'READY') {
      await page.getByTestId('roll').click()
    } else if (state.phase === 'TILE_EVENT') {
      await page.getByTestId('help').click()
    } else if (state.phase === 'MATH_CHALLENGE' || state.phase === 'SHOP_PURCHASE_CHALLENGE') {
      await page.getByRole('button', { name: '答案 ' + state.problem!.answer }).click()
    } else if (state.phase === 'REWARD') {
      if (state.config.mode === 'solo' && state.active === 1) await page.clock.fastForward(30_000)
      else await page.getByTestId('continue').click()
    } else if (state.phase === 'GAME_OVER') {
      throw new Error(`Game ended before reaching tile ${position}`)
    } else {
      await page.clock.fastForward(30_000)
    }
    await page.clock.fastForward(30_000)
  }
  throw new Error(`Could not reach tile ${position} in phase ${phase}`)
}

async function answerShop(page: Page) {
  await page.getByTestId('help').click()
  const state = await savedGame(page)
  await page.getByRole('button', { name: '答案 ' + state.problem!.answer }).click()
  await expect(page.locator('[data-kind="help"]')).toBeVisible()
  await page.getByTestId('continue').click()
  const purchaseQuestion = await savedGame(page)
  expect(purchaseQuestion.phase).toBe('SHOP_PURCHASE_CHALLENGE')
  const solvedEquation = purchaseQuestion.problem!.equation.replace('?', String(purchaseQuestion.problem!.answer))
  await page.getByRole('button', { name: '答案 ' + purchaseQuestion.problem!.answer }).click()
  await expect(page.locator('[data-kind="purchase"]')).toBeVisible()
  await expect(page.locator('[data-kind="purchase"]')).not.toContainText(solvedEquation)
  const purchased = await savedGame(page)
  expect(purchased.reward?.kind).toBe('purchase')
  expect(purchased.owners[purchaseQuestion.players[purchaseQuestion.active].position]).toBe(purchaseQuestion.active)
}

async function retryProblem(page: Page, equation: string, answer: number) {
  const challenge = page.getByRole('region', { name: '数学挑战' })
  const written = challenge.locator('.math-equation')
  const original = await savedGame(page)
  await expect(written).toHaveText(equation)
  await expect(challenge.locator('[data-answer]')).toHaveCount(3)
  const wrongAnswer = original.problem!.options.find(option => option !== answer)!
  await challenge.getByRole('button', { name: '答案 ' + wrongAnswer }).click()
  await expect(challenge.getByRole('status')).toContainText('一起数一数')
  expect(await savedGame(page)).toMatchObject({ attempts: 1, players: original.players, problem: original.problem })

  await challenge.getByRole('button', { name: /再听一次|再看一次/ }).click()
  await expect(written).toHaveText(equation)
  await challenge.getByRole('button', { name: '看演示' }).click()
  const solution = equation.replace('?', String(answer))
  await expect.poll(async () => {
    await page.clock.fastForward(1500)
    return written.textContent()
  }, { intervals: [20] }).toBe(solution)
  await expect(challenge.locator('.math-stage [data-visible="true"]')).toHaveCount(answer)
  await challenge.getByRole('button', { name: '答案 ' + answer }).click()
  await expect(page.locator('[data-kind="math"]')).toContainText(solution)
  const player = (await savedGame(page)).players[0]
  expect(player.coins).toBe(original.players[0].coins + 2)
  expect(player.solved).toBe(original.players[0].solved + 1)
}

async function finishGame(page: Page) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const game = await savedGame(page)
    if (game.phase === 'GAME_OVER') return
    if (game.phase === 'READY') {
      await page.getByTestId('roll').click()
    } else if (game.phase === 'TILE_EVENT') {
      await page.getByTestId('help').click()
    } else if (game.phase === 'MATH_CHALLENGE' || game.phase === 'SHOP_PURCHASE_CHALLENGE') {
      await page.getByRole('button', { name: '答案 ' + game.problem!.answer }).click()
    } else if (game.phase === 'REWARD') {
      if (game.active === 1) await page.clock.fastForward(30_000)
      else await page.getByTestId('continue').click()
    } else {
      await page.clock.fastForward(30_000)
    }
    await page.clock.runFor(400)
  }
  throw new Error('The game did not reach its results screen')
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('solo lap opens shops with questions, collects rent and awards stars', async ({ page }) => {
  await start(page, 'easy', 'rabbit')
  const initial = await savedGame(page)
  expect(initial.config.characters).toEqual(['rabbit', 'rabbit'])
  await expect(page.getByTestId('player-card-1')).toHaveCount(0)
  await expect(page.getByTestId('pawn-1')).toHaveCount(0)
  await rollTo(page, 1, 'TILE_EVENT')
  await answerShop(page)
  expect((await savedGame(page)).owners).toEqual({ 1: 0 })
  await page.getByTestId('continue').click()
  await expect(page.getByTestId('roll')).toBeEnabled()
  expect(await savedGame(page)).toMatchObject({ active: 0, phase: 'READY', turn: 2 })
  await expect(page.getByTestId('player-card-1')).toHaveCount(0)
  await expect(page.getByTestId('pawn-1')).toHaveCount(0)

  await rollTo(page, 2, 'MATH_CHALLENGE')
  const challenge = await savedGame(page)
  await retryProblem(page, challenge.problem!.equation, challenge.problem!.answer)
  await page.getByTestId('continue').click()
  await finishGame(page)
  const result = page.getByTestId('result')
  await expect(result).toBeVisible()
  await expect(result.getByRole('article')).toHaveCount(1)
  await expect(result.getByTestId('home')).toBeVisible()
  await result.getByTestId('again').click()
  await expect(page.getByTestId('roll')).toBeEnabled()
  const reset = await savedGame(page)
  expect(reset).toMatchObject({ turn: 1, phase: 'READY', active: 0 })
  expect(reset.owners).toEqual({})
  expect(reset.players[0]).toEqual({ character: 'rabbit', position: 0, laps: 0, coins: 5, stars: 0, solved: 0 })

  await page.getByTestId('pause').click()
  await page.getByTestId('home').click()
  await page.getByTestId('family').click()
  await expect(page.getByTestId('character-rabbit')).toContainText('上次选择')
  await page.getByTestId('character-rabbit').click()
  await expect(page.getByTestId('character-rabbit')).not.toContainText('上次选择')
})

test('restores a saved solo game without the old NPC turn or pawn', async ({ page }) => {
  await start(page, 'easy', 'fox')
  const saved = await savedGame(page)
  saved.config.characters = ['fox', 'bear']
  saved.players[1].character = 'bear'
  saved.players[1].position = 7
  saved.owners[4] = 1
  saved.active = 1
  saved.phase = 'AI_TURN'
  saved.turn = 2
  await page.evaluate(game => localStorage.setItem('little-math.game.v1', JSON.stringify(game)), saved)

  await page.reload()
  await expect(page.getByTestId('resume')).toBeVisible()
  await page.getByTestId('resume').click()

  expect(await savedGame(page)).toMatchObject({ active: 0, phase: 'READY', turn: 2, owners: {} })
  expect((await savedGame(page)).config.characters).toEqual(['fox', 'fox'])
  await expect(page.getByTestId('player-card-1')).toHaveCount(0)
  await expect(page.getByTestId('pawn-1')).toHaveCount(0)
})

test('without speech, a double roll moves once and the same move survives pause and reload', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(window, {
      speechSynthesis: { value: undefined },
      SpeechSynthesisUtterance: { value: undefined },
    })
  })
  await start(page, 'normal', 'cat')
  const pawn = page.getByTestId('pawn-0')
  await page.getByTestId('roll').dblclick()
  expect(await savedGame(page)).toMatchObject({ roll: 2, revision: 1, turn: 1, phase: 'ROLLING_DICE' })
  await advanceTo(page, { phase: 'MOVING', steps: 1 })
  await expect(pawn).toHaveAttribute('data-position', '1')
  await page.getByTestId('pause').click()
  const paused = await savedGame(page)
  expect(paused.paused).toBe(true)
  await page.clock.runFor(10_000)
  expect(await savedGame(page)).toEqual(paused)
  await page.getByTestId('resume').click()
  expect((await savedGame(page)).paused).toBe(false)
  await page.reload()
  await expect(page.getByTestId('resume')).toBeVisible()
  await page.clock.runFor(10_000)
  expect(await savedGame(page)).toMatchObject({ paused: true, phase: 'MOVING', steps: 1, players: paused.players })
  await page.getByTestId('resume').click()
  await advanceTo(page, { phase: 'MATH_CHALLENGE', steps: 2 })
  await expect(pawn).toHaveAttribute('data-position', '2')
  await page.getByRole('button', { name: '答案 2' }).click()
  await expect(page.locator('[data-kind="math"]')).toContainText('1 + 1 = 2')
  await page.getByTestId('continue').click()
  await advanceTo(page, { phase: 'READY', active: 0, turn: 2 })
  await page.getByTestId('pause').click()
  await page.getByTestId('home').click()
  await page.getByTestId('load').click()
  await expect(pawn).toHaveAttribute('data-position', '2')
  expect((await savedGame(page)).players[0]).toMatchObject({ character: 'cat', solved: 1, coins: 7 })
  if (await page.getByTestId('resume').isVisible()) await page.getByTestId('resume').click()
  await page.getByTestId('pause').click()
  await page.getByTestId('restart').click()
  await expect(pawn).toHaveAttribute('data-position', '0')
  expect(await savedGame(page)).toMatchObject({ turn: 1, phase: 'READY', paused: false })
})

test('family mode waits for both players to roll and keeps their wallets separate', async ({ page }) => {
  await start(page, 'advanced', 'bear', 'fox')
  expect((await savedGame(page)).config.characters).toEqual(['bear', 'fox'])
  await rollTo(page, 2, 'MATH_CHALLENGE')
  await expect(page.locator('.math-equation')).toHaveText('1 + ? = 2')
  await page.getByRole('button', { name: '答案 1' }).click()
  await page.getByTestId('continue').click()
  await page.clock.runFor(10_000)
  expect(await savedGame(page)).toMatchObject({ active: 1, phase: 'READY', turn: 2 })
  await rollTo(page, 4, 'TILE_EVENT', 1)
  await answerShop(page)
  await page.getByTestId('continue').click()
  const game = await savedGame(page)
  expect(game).toMatchObject({ active: 0, phase: 'READY', turn: 3, owners: { 4: 1 } })
  expect(game.players.map(player => player.coins)).toEqual([7, 2])
  await expect(page.getByTestId('roll')).toBeEnabled()
})

test('family lap counter and results follow the second player across start', async ({ page }) => {
  await start(page, 'normal', 'fox', 'cat')
  // Restore the last turn with a two-step roll left for the cat, one space before start.
  const game = await savedGame(page)
  game.turn = 12
  game.active = 1
  game.players[0].position = 19
  game.players[1].position = 23
  game.owners[1] = 1
  await page.evaluate(save => localStorage.setItem('little-math.game.v1', JSON.stringify(save)), game)
  await page.reload()
  await page.getByTestId('resume').click()
  const progress = page.getByLabel('圈数进度')
  await expect(progress).toHaveText('0 / 1 圈')

  await rollTo(page, 0, 'REWARD', 1)
  await expect(page.locator('[data-kind="start"]')).toBeVisible()
  expect((await savedGame(page)).players.map(player => player.laps)).toEqual([0, 1])
  await page.getByTestId('continue').click()
  await expect(progress).toBeVisible()
  await expect(progress).toHaveText('1 / 1 圈')
  await advanceTo(page, { phase: 'REWARD', steps: 2 })
  await expect(page.locator('[data-kind="income"]')).toBeVisible()
  await page.getByTestId('continue').click()

  const result = page.getByTestId('result')
  await expect(result).toBeVisible()
  await expect(result.getByRole('article').filter({ hasText: '小猫' }).locator('dd')).toHaveText(['8', '0', '1', '0'])
  await page.clock.runFor(400)
  await result.getByTestId('home').click()
  await expect(page.getByTestId('start')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('start')).toBeVisible()
  await expect(page.getByTestId('load')).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('little-math.game.v1'))).toBeNull()
  await page.getByTestId('family').click()
  await expect(page.getByTestId('character-fox')).toContainText('上次选择')
  await page.getByTestId('character-fox').click()
  await expect(page.getByTestId('character-cat')).toContainText('上次选择')
})
