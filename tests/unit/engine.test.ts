import { describe, expect, it } from 'vitest'
import {
  BOARD, createGame, gameReducer, getShops, isAI, isGameState, withoutSoloNpc,
  type GameCommand, type GameConfig, type GameState, type PlayerId,
} from '../../src/game/engine'

function fresh(options: Partial<GameConfig> = {}, seed = 123): GameState {
  return createGame({ mode: 'solo', difficulty: 'easy', characters: ['rabbit', 'bear'], laps: 1, ...options }, seed)
}

function play(game: GameState, command: GameCommand): GameState {
  return gameReducer(game, { ...command, revision: game.revision })
}

const proceed = (game: GameState) => play(game, { type: 'CONTINUE' })

function advance(game: GameState, ticks = 1): GameState {
  for (let i = 0; i < ticks; i++) game = play(game, { type: 'ADVANCE' })
  return game
}

/** Start one hop before the destination to exercise both movement and landing. */
function visit(index: number, coins = 5, owner?: PlayerId): GameState {
  const game = fresh()
  if (owner !== undefined) game.config.mode = 'family'
  game.phase = 'MOVING'
  game.roll = 1
  game.players[0].position = (index + BOARD.length - 1) % BOARD.length
  game.players[0].coins = coins
  if (owner !== undefined) game.owners[index] = owner
  return advance(game, 2)
}

function solve(game: GameState): GameState {
  return play(game, { type: 'ANSWER', answer: game.problem!.answer })
}

function takeTurn(game: GameState): GameState {
  if (isAI(game)) return advance(game)
  switch (game.phase) {
    case 'READY': return play(game, { type: 'ROLL' })
    case 'TILE_EVENT': {
      return play(game, { type: 'HELP' })
    }
    case 'MATH_CHALLENGE': return solve(game)
    case 'SHOP_PURCHASE_CHALLENGE': return solve(game)
    case 'REWARD': return proceed(game)
    default: return advance(game)
  }
}

describe('board and dice', () => {
  it('connects 24 unique cells clockwise around the park with six stops per street', () => {
    expect(BOARD).toHaveLength(24)
    expect(BOARD[0]).toMatchObject({ row: 6, col: 0, kind: 'start' })
    expect(BOARD[1]).toMatchObject({ row: 5, col: 0, shop: 'apple' })
    expect(new Set(BOARD.map(tile => tile.row * 7 + tile.col)).size).toBe(24)
    const counts: Record<string, number> = {}
    BOARD.forEach(({ row, col, kind, street, index }, i) => {
      expect(index).toBe(i)
      expect([row, col].some(n => n === 0 || n === 6)).toBe(true)
      const next = BOARD[(i + 1) % BOARD.length]
      expect(Math.abs(next.col - col) + Math.abs(next.row - row)).toBe(1)
      expect(street).toBe(['水果街', '动物街', '游乐街', '宝藏街'][Math.floor(i / 6)])
      counts[kind] = (counts[kind] ?? 0) + 1
    })
    expect(counts).toEqual({ start: 1, shop: 8, math: 6, lucky: 3, treasure: 2, park: 2, rest: 2 })
  })

  it.each(['easy', 'normal', 'advanced'] as const)('uses the right range on %s and preserves the input', difficulty => {
    const rolls = new Set<number>()
    for (let seed = 0; seed < 100; seed++) {
      const game = fresh({ difficulty }, seed)
      const rolled = play(game, { type: 'ROLL' })
      expect(rolled).toEqual(play(game, { type: 'ROLL' }))
      expect(game.seed).toBe(seed)
      expect(game.roll).toBe(0)
      rolls.add(rolled.roll)
    }
    expect([...rolls].sort()).toEqual(difficulty === 'easy' ? [1, 2, 3] : [1, 2, 3, 4, 5, 6])
  })

  it('announces the roll, moves one hop at a time, then lands exactly once', () => {
    const game = fresh()
    const rolled = play(game, { type: 'ROLL' })
    expect(rolled.phase).toBe('ROLLING_DICE')
    expect(play(rolled, { type: 'ROLL' })).toBe(rolled)
    let moving = advance(rolled)
    expect(moving).toMatchObject({ phase: 'MOVING', steps: 0 })
    for (let step = 1; step <= rolled.roll; step++) {
      const previous = moving
      moving = advance(moving)
      expect(moving).toMatchObject({ phase: 'MOVING', steps: step, problem: null, reward: null })
      expect(moving.players[0].position).toBe(step)
      expect(previous.players[0].position).toBe(step - 1)
      expect(gameReducer(moving, { type: 'ADVANCE', revision: previous.revision })).toBe(moving)
    }
    const landed = advance(moving)
    expect(landed.phase).toBe(['', 'TILE_EVENT', 'MATH_CHALLENGE', 'MATH_CHALLENGE'][rolled.roll])
    expect(advance(landed)).toBe(landed)
  })
})

describe('shops and rewards', () => {
  it('opens a shop with a math answer and records the purchase wallet', () => {
    const game = visit(1)
    expect(game.phase).toBe('TILE_EVENT')
    const question = play(game, { type: 'HELP' })
    expect(question.phase).toBe('MATH_CHALLENGE')
    const helped = proceed(solve(question))
    expect(helped).toMatchObject({ phase: 'SHOP_PURCHASE_CHALLENGE', reward: null, owners: {} })
    const bought = solve(helped)
    expect(bought.reward).toEqual({
      kind: 'purchase',
      changes: [{ player: 0, coinsBefore: 5, coinsAfter: 3, starsBefore: 0, starsAfter: 0, overflow: 0 }],
    })
    expect(bought.players[0].coins).toBe(3)
    expect(getShops(bought, 0)).toEqual([BOARD[1]])
    expect(getShops(game, 0)).toEqual([])
    expect(gameReducer(bought, { type: 'CONTINUE', revision: question.revision })).toBe(bought)
    expect(play(bought, { type: 'CONTINUE' })).not.toBe(bought)
    const skipped = play(game, { type: 'SKIP' })
    expect(skipped).toMatchObject({ owners: {}, active: 0, phase: 'READY', turn: 2 })
    expect(skipped.players[0].coins).toBe(5)
    expect(skipped.players[1]).toEqual(game.players[1])
  })

  it('requires a shop answer even with coins and buys the shop after the answer', () => {
    const game = visit(4, 0)
    const question = play(game, { type: 'HELP' })
    expect(question.phase).toBe('MATH_CHALLENGE')
    const helped = solve(question)
    expect(helped.reward?.kind).toBe('help')
    const returned = proceed(helped)
    expect(returned).toMatchObject({ phase: 'SHOP_PURCHASE_CHALLENGE', active: 0, turn: 1, problem: expect.any(Object), reward: null })
    expect(returned.owners).toEqual({})
    const wrongAnswer = returned.problem!.options.find(option => option !== returned.problem!.answer)!
    const retry = play(returned, { type: 'ANSWER', answer: wrongAnswer })
    expect(retry).toMatchObject({ phase: 'SHOP_PURCHASE_CHALLENGE', attempts: 1, owners: {} })
    const bought = solve(retry)
    expect(bought).toMatchObject({ phase: 'REWARD', problem: null, reward: { kind: 'purchase' }, owners: { 4: 0 } })
    expect(bought.players[0]).toMatchObject({ coins: 0, position: 4, solved: 2 })
    const settled = proceed(bought)
    expect(settled.players[0].coins).toBe(0)
    expect(settled.owners[4]).toBe(0)
  })

  it('transfers one visitor coin to the other player, including overflow into stars', () => {
    const paid = visit(1, 1, 1)
    expect(paid.players.map(p => p.coins)).toEqual([0, 6])
    expect(paid.reward?.kind).toBe('visit')
    expect(paid.reward?.changes.map(change => change.player)).toEqual([0, 1])
    expect(advance(paid)).toBe(paid)
    expect(proceed(paid).players).toEqual(paid.players)

    const full = fresh({ mode: 'family' })
    full.owners[1] = 0
    full.players[0].coins = 10
    full.active = 1
    full.phase = 'MOVING'
    full.roll = 1
    const aiVisit = advance(full, 2)
    expect(aiVisit.players[0]).toMatchObject({ coins: 10, stars: 1 })
    expect(aiVisit.reward?.changes[1]).toMatchObject({ player: 0, overflow: 1 })
    expect(aiVisit.players[1].coins).toBe(4)
  })

  it('allows a free visit with an empty purse and pays income at home', () => {
    const free = visit(1, 0, 1)
    expect(free.players.map(p => p.coins)).toEqual([0, 5])
    expect(free.reward?.kind).toBe('freeVisit')
    const income = visit(1, 5, 0)
    expect(income.players.map(p => p.coins)).toEqual([6, 5])
    expect(income.reward?.kind).toBe('income')
  })

  it('adds a math question to lucky and rest stops while keeping their rewards', () => {
    const treasure = visit(6, 9)
    expect(treasure.players[0]).toMatchObject({ coins: 10, stars: 2 })
    expect(treasure.reward?.changes[0].overflow).toBe(2)
    const lucky = visit(3)
    expect(lucky.phase).toBe('MATH_CHALLENGE')
    const luckyAnswer = solve(lucky)
    expect(luckyAnswer.reward?.kind).toBe('lucky')
    expect([6, 7]).toContain(luckyAnswer.players[0].coins)
    expect(luckyAnswer.players[0].solved).toBe(1)
    const rest = solve(visit(17))
    expect(rest.reward?.kind).toBe('rest')
    expect(rest.players[0]).toMatchObject({ coins: 6, solved: 1 })
    expect(visit(15).phase).toBe('MATH_CHALLENGE')
    const park = fresh()
    park.players[0].solved = 2
    park.players[0].position = 14
    park.phase = 'MOVING'
    park.roll = 1
    expect(advance(park, 2).players[0].stars).toBe(1)
  })

  it('allows unlimited retries at no cost and rewards a correct answer only once', () => {
    const game = visit(2)
    const problem = game.problem!
    expect(game.phase).toBe('MATH_CHALLENGE')
    expect(game.recentKeys).toEqual([problem.key])
    expect(play(game, { type: 'ANSWER', answer: -1 })).toBe(game)
    const wrong = problem.options.find(n => n !== problem.answer)!
    let retry = game
    for (let attempt = 1; attempt <= 5; attempt++) {
      retry = play(retry, { type: 'ANSWER', answer: wrong })
      expect(retry.problem).toEqual(problem)
      expect(retry.attempts).toBe(attempt)
      expect(retry.players).toEqual(game.players)
      expect(advance(retry)).toBe(retry)
    }
    const correct = solve(retry)
    expect(correct.problem).toEqual(problem)
    expect(correct.reward?.kind).toBe('math')
    expect(correct.players[0]).toMatchObject({ coins: 7, solved: 1 })
    expect(solve(correct)).toBe(correct)
    expect(proceed(correct)).toMatchObject({ problem: null, attempts: 0 })
  })

  it('keeps solo math turns on the selected player without an NPC turn', () => {
    const question = visit(2)
    const npcSlot = question.players[1]
    const settled = proceed(solve(question))
    expect(settled).toMatchObject({ active: 0, phase: 'READY', turn: 2 })
    expect(isAI(settled)).toBe(false)
    expect(settled.players[1]).toEqual(npcSlot)
    expect(settled.config.characters).toEqual(['rabbit', 'rabbit'])
  })

  it('creates solo games with the chosen character in the unused player slot', () => {
    const game = fresh()
    expect(game.config.characters).toEqual(['rabbit', 'rabbit'])
    expect(game.players[1].character).toBe('rabbit')
    expect(isAI(game)).toBe(false)
  })
})

describe('park crossings', () => {
  it('ends family games when either player reaches the configured lap and reports that progress', () => {
    const game = fresh({ mode: 'family', laps: 2 })
    game.players[0].laps = 1
    game.players[1].laps = 2
    game.active = 1
    game.phase = 'REWARD'
    game.reward = { kind: 'rest', changes: [] }
    const finished = play(game, { type: 'CONTINUE' })
    expect(finished.phase).toBe('GAME_OVER')
    expect(finished.players[1].laps).toBe(2)
  })

  it.each(['easy', 'normal', 'advanced'] as const)('offers repeated math practice across the lap on %s', difficulty => {
    // The route skips normal math stops and crosses both parks mid-roll.
    const rolls = difficulty === 'easy' ? [3, 3, 3, 3, 1, 3, 3, 3, 2] : [6, 6, 6, 6]
    let game = fresh({ laps: 3, difficulty })
    for (let lap = 0; lap < 3; lap++) {
      const positions: number[] = []
      for (const roll of rolls) {
        expect(game.phase).toBe('READY')
        game = { ...play(game, { type: 'ROLL' }), roll }
        const turn = game.turn
        for (let count = 0; game.turn === turn && game.phase !== 'GAME_OVER' && count < 20; count++) {
          if (game.phase === 'MATH_CHALLENGE') {
            expect(game.problem?.difficulty).toBe(difficulty)
            expect(game.steps).toBeLessThanOrEqual(roll)
            positions.push(game.players[0].position)
          }
          game = game.phase === 'TILE_EVENT' ? play(game, { type: 'SKIP' }) : takeTurn(game)
          expect(isGameState(game)).toBe(true)
        }
      }
      expect(positions.length).toBeGreaterThanOrEqual(2)
      expect(game.players[0].laps).toBe(lap + 1)
      expect(game.players[0].solved).toBeGreaterThanOrEqual(2 * (lap + 1))
      expect(game.players[0].position).toBe(0)
    }
    expect(game.phase).toBe('GAME_OVER')
  })

  it('resumes a saved park question and reward, then lands on the next shop once', () => {
    const game = fresh()
    game.players[0].position = 13
    game.phase = 'MOVING'
    game.roll = 3
    const crossing = advance(game, 2)
    const question = advance(crossing)
    expect(question).toMatchObject({ phase: 'MATH_CHALLENGE', steps: 2, roll: 3 })
    expect(gameReducer(question, { type: 'ADVANCE', revision: crossing.revision })).toBe(question)
    const wrong = question.problem!.options.find(n => n !== question.problem!.answer)!
    const retry = play(question, { type: 'ANSWER', answer: wrong })
    const paused = play(retry, { type: 'PAUSE' })
    const restored: unknown = JSON.parse(JSON.stringify(paused))
    if (!isGameState(restored)) throw new Error('Lost park question')
    expect(restored.attempts).toBe(1)
    expect(advance(restored)).toBe(restored)
    const paid = solve(play(restored, { type: 'RESUME' }))
    expect(solve(paid)).toBe(paid)
    const receipt: unknown = JSON.parse(JSON.stringify(paid))
    if (!isGameState(receipt)) throw new Error('Lost park reward')
    expect(receipt.players[0]).toMatchObject({ position: 15, solved: 1, coins: 7 })
    const resumed = proceed(receipt)
    expect(resumed).toMatchObject({ phase: 'MOVING', steps: 3, roll: 3, attempts: 0, problem: null })
    expect(proceed(resumed)).toBe(resumed)
    const shop = advance(resumed)
    expect(shop.phase).toBe('TILE_EVENT')
    expect(shop.players[0]).toMatchObject({ position: 16, solved: 1, coins: 7 })
  })

  it('counts help toward the first goal and resumes a roll through both a park and start', () => {
    const shop = visit(13, 0)
    shop.config.difficulty = 'normal'
    const firstAnswer = solve(play(shop, { type: 'HELP' }))
    const purchaseAnswer = solve(proceed(firstAnswer))
    const helped = proceed(purchaseAnswer)
    // Pick up the child's next two rolls after the shop.
    const first = advance({ ...helped, active: 0, phase: 'MOVING', steps: 0, roll: 6 }, 3)
    expect(first.phase).toBe('MOVING')
    expect(first.players[0]).toMatchObject({ position: 16, solved: 2, coins: 0 })
    const atNextShop = advance(first, 4)
    expect(atNextShop.players[0].position).toBe(19)
    const second = advance({ ...atNextShop, phase: 'MOVING', steps: 0, roll: 6 }, 3)
    expect(second.phase).toBe('MOVING')
    expect(second.players[0]).toMatchObject({ position: 22, solved: 2, coins: 0 })
    const resumed = second
    const start = advance(resumed, 3)
    expect(start.reward?.kind).toBe('start')
    expect(start.players[0]).toMatchObject({ position: 0, laps: 1, solved: 2, coins: 2 })
    const destination = advance(proceed(start))
    expect(destination.phase).toBe('TILE_EVENT')
    expect(destination.players[0].position).toBe(1)
    expect(play(destination, { type: 'SKIP' }).phase).toBe('GAME_OVER')
  })

  it('uses each family player’s own progress', () => {
    const family = fresh({ mode: 'family' })
    family.active = 1
    family.players[0].solved = 3
    family.players[1].position = 20
    family.phase = 'MOVING'
    family.roll = 2
    expect(advance(family, 2).phase).toBe('MATH_CHALLENGE')
  })

  it('settles the final park hop once and gives a star instead when the checkpoint is met', () => {
    const park = visit(15)
    const next = proceed(solve(park))
    expect(next.phase).toBe('READY')
    expect(next.players[0]).toMatchObject({ position: 15, solved: 1, coins: 7, stars: 0 })
    const met = fresh()
    met.players[0].position = 14
    met.players[0].solved = 1
    const destination = advance({ ...met, phase: 'MOVING', roll: 1 }, 2)
    expect(destination.reward?.kind).toBe('park')
    expect(destination.players[0].stars).toBe(1)
    const crossing = advance({ ...met, phase: 'MOVING', roll: 2 }, 2)
    expect(crossing.players[0]).toMatchObject({ position: 16, solved: 1, stars: 0 })
  })
})

describe('turns, laps and controls', () => {
  it('plays a first lap from opening an apple shop through addition, subtraction and stars', () => {
    let game = fresh({}, 0)
    const lessons: string[] = []
    for (let count = 0; count < 500 && game.phase !== 'GAME_OVER'; count++) {
      if (game.phase === 'MATH_CHALLENGE' || game.phase === 'SHOP_PURCHASE_CHALLENGE') {
        lessons.push(game.problem!.kind)
      }
      game = takeTurn(game)
    }
    expect(game.phase).toBe('GAME_OVER')
    expect(game.owners[1]).toBe(0)
    expect(lessons.length).toBeGreaterThan(2)
    expect(lessons).toContain('add')
    expect(game.players[0].solved).toBe(lessons.length)
    expect(game.players[0].stars).toBeGreaterThan(0)
  })

  it('lands on start exactly once, celebrates, then starts a clean game', () => {
    const reward = visit(0, 9)
    expect(reward.players[0]).toMatchObject({ coins: 10, stars: 1, laps: 1, position: 0 })
    expect(reward.reward?.kind).toBe('start')
    const over = proceed(reward)
    expect(over.phase).toBe('GAME_OVER')
    expect(play(over, { type: 'ROLL' })).toBe(over)
    expect(advance(over)).toBe(over)
    const restarted = play(over, { type: 'RESTART' })
    expect(restarted).toEqual({ ...fresh({}, restarted.seed), revision: over.revision + 1 })
  })

  it('pays once while passing start, then walks the rest of the roll and resolves the destination', () => {
    const game = fresh({ laps: 2 })
    game.players[0].position = 23
    game.phase = 'MOVING'
    game.roll = 3
    const crossing = advance(game)
    expect(crossing.players[0]).toMatchObject({ position: 0, laps: 1, coins: 5 })
    const paid = advance(crossing)
    expect(paid.players[0].coins).toBe(7)
    expect(paid.reward?.kind).toBe('start')
    const resumed = proceed(JSON.parse(JSON.stringify(paid)))
    expect(resumed).toMatchObject({ phase: 'MOVING', steps: 2, reward: null })
    expect(resumed.players[0].position).toBe(1)
    expect(proceed(resumed)).toBe(resumed)
    const destination = advance(resumed, 2)
    expect(destination.players[0]).toMatchObject({ position: 2, coins: 7, laps: 1 })
    expect(destination.phase).toBe('MATH_CHALLENGE')
    expect(proceed(solve(destination))).toMatchObject({ active: 0, phase: 'READY' })
  })

  it('keeps solo turns on the selected child throughout the game', () => {
    const game = play(visit(1), { type: 'SKIP' })
    expect(game).toMatchObject({ active: 0, phase: 'READY', turn: 2 })
    expect(isAI(game)).toBe(false)
    expect(play(game, { type: 'ROLL' }).phase).toBe('ROLLING_DICE')
  })

  it('removes legacy solo NPC turns and refunds NPC shop payments from saved games', () => {
    const oldGame = fresh({ mode: 'family' })
    oldGame.config.mode = 'solo'
    oldGame.config.characters = ['rabbit', 'bear']
    oldGame.players[1].character = 'bear'
    oldGame.active = 1
    oldGame.players[1].position = 0
    oldGame.owners[1] = 0
    oldGame.phase = 'MOVING'
    oldGame.roll = 1
    const visiting = advance(oldGame, 2)
    expect(visiting.reward?.kind).toBe('visit')
    expect(isGameState(visiting)).toBe(true)

    const migrated = withoutSoloNpc(visiting)
    expect(migrated).toMatchObject({ active: 0, phase: 'READY', turn: visiting.turn })
    expect(migrated.config.characters).toEqual(['rabbit', 'rabbit'])
    expect(migrated.players[0]).toMatchObject({ coins: 5, stars: 0 })
    expect(migrated.players[1]).toMatchObject({ character: 'rabbit', position: 0, coins: 5, stars: 0 })
    expect(migrated.owners).toEqual({ 1: 0 })
    expect(isGameState(migrated)).toBe(true)
  })

  it('turns visits to an NPC-owned shop into a free visit when loading an old solo save', () => {
    const oldGame = fresh({ mode: 'family' })
    oldGame.config.mode = 'solo'
    oldGame.config.characters = ['rabbit', 'bear']
    oldGame.players[1].character = 'bear'
    oldGame.players[0].position = 0
    oldGame.players[0].coins = 5
    oldGame.owners[1] = 1
    oldGame.phase = 'MOVING'
    oldGame.roll = 1
    const visiting = advance(oldGame, 2)
    expect(visiting.reward?.kind).toBe('visit')
    const migrated = withoutSoloNpc(visiting)
    expect(migrated.reward).toMatchObject({ kind: 'freeVisit' })
    expect(migrated.players[0]).toMatchObject({ coins: 5, stars: 0 })
    expect(migrated.owners).toEqual({})
    expect(isGameState(migrated)).toBe(true)
  })

  it('lets the second family player finish the round after the first reaches the goal', () => {
    const first = visit(0)
    first.config.mode = 'family'
    const second = proceed(first)
    expect(second).toMatchObject({ active: 1, phase: 'READY' })
    expect(isAI(second)).toBe(false)
    const rolled = play(second, { type: 'ROLL' })
    rolled.players[1].position = 6 - rolled.roll
    let moving = advance(rolled)
    for (let i = 0; i < rolled.roll; i++) moving = advance(moving)
    const result = proceed(advance(moving))
    expect(result.phase).toBe('GAME_OVER')
    expect(result.players[1]).toMatchObject({ laps: 0, position: 6, coins: 8 })
  })
})

describe('pause, restart and saved progress', () => {
  it.each([
    { mode: 'solo', difficulty: 'easy', laps: 1 },
    { mode: 'solo', difficulty: 'normal', laps: 3 },
    { mode: 'family', difficulty: 'advanced', laps: 2 },
    { mode: 'family', difficulty: 'easy', laps: 3 },
  ] as const)('plays a full $mode game on $difficulty for $laps lap(s) through JSON snapshots', settings => {
    let game = fresh(settings, 88)
    for (let count = 0; count < 1500 && game.phase !== 'GAME_OVER'; count++) {
      const snapshot = JSON.stringify(game)
      const restored: unknown = JSON.parse(snapshot)
      if (!isGameState(restored)) throw new Error('Lost progress at ' + snapshot)
      const next = takeTurn(restored)
      expect(next.revision).toBe(game.revision + 1)
      expect(JSON.stringify(restored)).toBe(snapshot)
      game = next
    }
    expect(game.phase).toBe('GAME_OVER')
    expect(isGameState(game)).toBe(true)
    if (settings.mode === 'solo') expect(game.players[0].laps).toBe(settings.laps)
    else expect(Math.max(...game.players.map(player => player.laps))).toBe(settings.laps)
  })

  it('invalidates pending ticks across pause, resume and restart', () => {
    const moving = advance(play(fresh(), { type: 'ROLL' }))
    const tick = { type: 'ADVANCE', revision: moving.revision } as const
    const paused = play(moving, { type: 'PAUSE' })
    expect(paused.paused).toBe(true)
    expect(advance(paused)).toBe(paused)
    expect(gameReducer(paused, tick)).toBe(paused)
    const resumed = play(paused, { type: 'RESUME' })
    expect(resumed).toEqual({ ...moving, revision: moving.revision + 2 })
    expect(gameReducer(resumed, tick)).toBe(resumed)
    expect(advance(resumed).steps).toBe(1)
    const reset = play(paused, { type: 'RESTART' })
    expect(reset).toMatchObject({ paused: false, phase: 'READY', roll: 0, steps: 0 })
    expect(gameReducer(reset, { type: 'ROLL', revision: 0 })).toBe(reset)
    const bought = play(visit(1), { type: 'SKIP' })
    const clean = play(bought, { type: 'RESTART' })
    expect(clean).toMatchObject({ owners: {}, reward: null, turn: 1, phase: 'READY' })
    expect(clean.players[0].coins).toBe(5)
  })

  it('rejects invalid boards, inconsistent phases, malformed questions and incomplete receipts', () => {
    const game = fresh()
    const math = visit(2)
    const paid = visit(1, 5, 1)
    const broken = [
      null, [], {}, { ...game, version: 2 }, { ...game, config: { ...game.config, laps: 0 } },
      { ...game, players: [{ ...game.players[0], coins: -1 }, game.players[1]] },
      { ...game, players: [game.players[0], { ...game.players[1], position: BOARD.length }] },
      { ...game, owners: { 2: 1 } }, { ...game, owners: { 1: 2 } },
      { ...game, phase: 'AI_TURN' }, { ...game, phase: 'GAME_OVER' },
      { ...game, phase: 'MOVING', roll: 4 }, { ...game, phase: 'MOVING', roll: 1, steps: 2 },
      { ...game, phase: 'TILE_EVENT', roll: 1, steps: 1 },
      { ...math, problem: null }, { ...math, problem: { ...math.problem, answer: 99 } },
      { ...math, roll: 2 }, { ...solve(math), roll: 2 }, { ...visit(15), steps: 0 },
      { ...paid, reward: null }, { ...paid, reward: { kind: 'visit', changes: [] } },
      { ...paid, reward: { ...paid.reward, kind: 'help' } },
    ]
    for (const value of broken) expect(isGameState(value)).toBe(false)
  })

  it('restores the help and purchase questions without paying twice', () => {
    const help = play(visit(4, 0), { type: 'HELP' })
    const paused = play(help, { type: 'PAUSE' })
    expect(solve(paused)).toBe(paused)
    const restored: unknown = JSON.parse(JSON.stringify(paused))
    if (!isGameState(restored)) throw new Error('Expected a resumable help question')
    const reward = solve(play(restored, { type: 'RESUME' }))
    expect(isGameState(reward)).toBe(true)
    const purchaseQuestion = proceed(reward)
    expect(purchaseQuestion.phase).toBe('SHOP_PURCHASE_CHALLENGE')
    const restoredQuestion: unknown = JSON.parse(JSON.stringify(purchaseQuestion))
    if (!isGameState(restoredQuestion)) throw new Error('Expected a resumable purchase question')
    const purchased = solve(restoredQuestion)
    expect(purchased).toMatchObject({ reward: { kind: 'purchase' }, owners: { 4: 0 }, players: [{ coins: 0, solved: 2 }, expect.any(Object)] })
  })
})
