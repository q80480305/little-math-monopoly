import { generateProblem } from '../math'
import { BOARD, type ShopTile } from './boardConfig'
import type {
  BalanceChange, Character, GameAction, GameConfig, GameState, Player, PlayerId, RewardKind,
} from './gameState'

const SEED_RANGE = 2 ** 32
const SEED_STEP = 0x6d2b79f5
const parks = BOARD.filter(tile => tile.kind === 'park').map(tile => tile.index)
export const COIN_LIMIT = 10
export const HISTORY_LIMIT = 10

function newPlayer(character: Character): Player {
  return { character, position: 0, laps: 0, coins: 5, stars: 0, solved: 0 }
}

export function createGame(config: GameConfig, seed = Math.random() * SEED_RANGE): GameState {
  const [first, second] = config.characters
  const secondPlayer = config.mode === 'family' ? second : first
  return {
    version: 1,
    config: { ...config, characters: [first, secondPlayer] },
    players: [newPlayer(first), newPlayer(secondPlayer)],
    owners: {},
    active: 0,
    turn: 1,
    phase: 'READY',
    paused: false,
    roll: 0,
    steps: 0,
    problem: null,
    attempts: 0,
    recentKeys: [],
    reward: null,
    revision: 0,
    seed: seed >>> 0,
  }
}

export function isAI(state: GameState): boolean {
  // Kept for validating and migrating saves created before solo play removed the NPC.
  return state.config.mode === 'solo' && state.active === 1
}

export function toSoloGame(game: GameState): GameState {
  const wasFamilyGame = game.config.mode === 'family'
  const hasNpcShop = Object.values(game.owners).some(owner => owner === 1)
  const hasLegacyCharacter = game.config.characters[0] !== game.config.characters[1]
  if (!wasFamilyGame && game.active === 0 && !hasNpcShop && !hasLegacyCharacter) return game

  const character = game.config.characters[0]
  const players: [Player, Player] = [game.players[0], newPlayer(character)]
  const owners = Object.fromEntries(Object.entries(game.owners).filter(([, owner]) => owner === 0))
  const config = { ...game.config, mode: 'solo' as const, characters: [character, character] as [Character, Character] }

  if (game.active === 1) {
    if (game.reward?.kind === 'visit' && game.reward.changes[1]?.player === 0) {
      const income = game.reward.changes[1]
      players[0] = { ...players[0], coins: income.coinsBefore, stars: income.starsBefore }
    }
    return {
      ...game, config, players, owners, active: 0,
      phase: game.phase === 'GAME_OVER' && players[0].laps >= game.config.laps ? 'GAME_OVER' : 'READY',
      roll: 0, steps: 0, problem: null, attempts: 0, reward: null,
    }
  }

  if (game.reward?.kind === 'visit' && game.reward.changes[1]?.player === 1) {
    const payment = game.reward.changes[0]
    const changes: BalanceChange[] = [{
      player: 0, coinsBefore: payment.coinsBefore, coinsAfter: payment.coinsBefore,
      starsBefore: payment.starsBefore, starsAfter: payment.starsBefore, overflow: 0,
    }]
    players[0] = { ...players[0], coins: payment.coinsBefore, stars: payment.starsBefore }
    return { ...game, config, players, owners, reward: { kind: 'freeVisit', changes } }
  }

  return { ...game, config, players, owners }
}

export function reachedGoal(game: GameState): boolean {
  if (game.config.mode === 'solo') return game.players[0].laps >= game.config.laps
  return game.active === 1 && game.players.some(player => player.laps >= game.config.laps)
}

// Mulberry32 stores just one word. Restoring a save or replaying a reducer
// action generates the same dice, questions and bonuses.
function random(game: GameState): number {
  game.seed = (game.seed + SEED_STEP) >>> 0
  let n = game.seed
  n = Math.imul(n ^ (n >>> 15), n | 1)
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
  return ((n ^ (n >>> 14)) >>> 0) / SEED_RANGE
}

function rollDice(game: GameState) {
  const sides = game.config.difficulty === 'easy' ? 3 : 6
  game.roll = 1 + Math.floor(random(game) * sides)
  game.phase = 'ROLLING_DICE'
}

function finishTurn(game: GameState) {
  game.reward = null
  game.problem = null
  game.attempts = 0
  game.roll = 0
  game.steps = 0

  if (reachedGoal(game)) {
    game.phase = 'GAME_OVER'
    return
  }

  game.active = game.config.mode === 'family' ? (game.active === 0 ? 1 : 0) : 0
  game.turn++
  game.phase = isAI(game) ? 'AI_TURN' : 'READY'
}

function changeBalance(game: GameState, id: PlayerId, coins: number, stars = 0): BalanceChange {
  const player = game.players[id]
  const coinsBefore = player.coins
  const starsBefore = player.stars
  const overflow = Math.max(0, coinsBefore + coins - COIN_LIMIT)
  player.coins = Math.max(0, coinsBefore + coins - overflow)
  player.stars += stars + overflow
  return { player: id, coinsBefore, coinsAfter: player.coins, starsBefore, starsAfter: player.stars, overflow }
}

function reward(game: GameState, kind: RewardKind, coins: number, stars = 0) {
  const changes = [changeBalance(game, game.active, coins, stars)]
  if (kind === 'visit') {
    const owner = game.active === 0 ? 1 : 0
    changes.push(changeBalance(game, owner, 1))
  }
  game.reward = { kind, changes }
  game.phase = 'REWARD'
}

function challenge(
  game: GameState,
  preserveSeed = false,
  phase: 'MATH_CHALLENGE' | 'SHOP_PURCHASE_CHALLENGE' = 'MATH_CHALLENGE',
  excludeKey?: string,
) {
  const seed = game.seed
  const recentKeys = game.recentKeys
  const problemKeys = excludeKey ? [...recentKeys, excludeKey].slice(-HISTORY_LIMIT) : recentKeys
  const problem = generateProblem(game.config.difficulty, problemKeys, () => random(game))
  if (preserveSeed) {
    game.seed = seed
    game.recentKeys = recentKeys
  }
  game.problem = problem
  if (!preserveSeed) game.recentKeys = [...game.recentKeys, problem.key].slice(-HISTORY_LIMIT)
  game.phase = phase
}

function rewardCorrectAnswer(game: GameState) {
  const player = game.players[game.active]
  player.solved++
  const tile = BOARD[player.position]
  if (game.phase === 'SHOP_PURCHASE_CHALLENGE') {
    game.problem = null
    game.attempts = 0
    if (tile.kind === 'shop' && game.owners[tile.index] === undefined) purchase(game, tile)
    else finishTurn(game)
    return
  }
  if (tile.kind === 'shop') reward(game, 'help', player.coins >= tile.price ? 0 : 3)
  else if (tile.kind === 'lucky') reward(game, 'lucky', random(game) < 0.5 ? 1 : 2)
  else if (tile.kind === 'rest') reward(game, 'rest', 1)
  else reward(game, 'math', 2)
}

function purchase(game: GameState, shop: ShopTile) {
  game.owners = { ...game.owners, [shop.index]: game.active }
  reward(game, 'purchase', -shop.price)
}

function visitShop(game: GameState, shop: ShopTile) {
  const owner = game.owners[shop.index]
  const { coins } = game.players[game.active]
  if (owner === game.active) return reward(game, 'income', 1)
  if (owner !== undefined) {
    if (coins === 0) return reward(game, 'freeVisit', 0)
    return reward(game, 'visit', -1)
  }
  if (isAI(game)) {
    if (coins >= shop.price) return purchase(game, shop)
    return finishTurn(game)
  }
  game.phase = 'TILE_EVENT'
}

// Each park is a checkpoint for the cumulative number of human answers.
// Regular math and shop help both count toward that player's goal.
export function needsParkChallenge(game: GameState, solved: number): boolean {
  const player = game.players[game.active]
  const checkpoint = parks.indexOf(player.position)
  return checkpoint >= 0 && !isAI(game) && solved < player.laps * parks.length + checkpoint + 1
}

function land(game: GameState) {
  const player = game.players[game.active]
  const tile = BOARD[player.position]
  switch (tile.kind) {
    case 'start': return reward(game, 'start', 2)
    case 'shop': return visitShop(game, tile)
    case 'math': return isAI(game) ? rewardCorrectAnswer(game) : challenge(game)
    case 'lucky':
      return isAI(game) ? reward(game, 'lucky', random(game) < 0.5 ? 1 : 2) : challenge(game)
    case 'treasure': return reward(game, 'treasure', 3)
    case 'park': return reward(game, 'park', 0, 1)
    case 'rest': return isAI(game) ? reward(game, 'rest', 1) : challenge(game)
  }
}

function moveOne(game: GameState) {
  const player = game.players[game.active]
  player.position = (player.position + 1) % BOARD.length
  if (player.position === 0) player.laps++
  game.steps++
  game.phase = 'MOVING'
}

function continueReward(game: GameState) {
  const kind = game.reward?.kind
  const previousProblemKey = game.problem?.key
  game.reward = null
  game.problem = null
  game.attempts = 0
  if (kind === 'help') {
    const tile = BOARD[game.players[game.active].position]
    if (tile.kind === 'shop' && game.owners[tile.index] === undefined && game.players[game.active].coins >= tile.price) {
      challenge(game, true, 'SHOP_PURCHASE_CHALLENGE', previousProblemKey)
    } else {
      finishTurn(game)
    }
    return
  }
  // Move off the start or park on the first remaining hop. A restored game
  // can then continue without triggering the same checkpoint twice.
  if (game.steps < game.roll) return moveOne(game)
  finishTurn(game)
}

function chooseShopAction(game: GameState, action: GameAction): boolean {
  const player = game.players[game.active]
  const shop = BOARD[player.position]
  if (shop.kind !== 'shop' || game.owners[shop.index] !== undefined) return false

  if (action.type === 'SKIP') finishTurn(game)
  else if (action.type === 'HELP') challenge(game, true)
  else return false
  return true
}

function checkAnswer(game: GameState, answer: number): boolean {
  const { problem } = game
  if (!problem || !problem.options.includes(answer)) return false
  if (answer !== problem.answer) {
    game.attempts++
    return true
  }

  rewardCorrectAnswer(game)
  return true
}

function play(game: GameState, action: GameAction): boolean {
  switch (game.phase) {
    case 'READY':
    case 'AI_TURN':
      if (action.type !== (game.phase === 'READY' ? 'ROLL' : 'ADVANCE')) return false
      rollDice(game)
      return true
    case 'ROLLING_DICE':
      if (action.type !== 'ADVANCE') return false
      game.phase = 'MOVING'
      return true
    case 'MOVING': {
      if (action.type !== 'ADVANCE') return false
      const player = game.players[game.active]
      if (game.steps > 0 && needsParkChallenge(game, player.solved)) challenge(game)
      else if (game.steps === game.roll || (game.steps > 0 && player.position === 0)) land(game)
      else moveOne(game)
      return true
    }
    case 'TILE_EVENT': return chooseShopAction(game, action)
    case 'MATH_CHALLENGE':
    case 'SHOP_PURCHASE_CHALLENGE':
      return action.type === 'ANSWER' && checkAnswer(game, action.answer)
    case 'REWARD':
      if (action.type !== (isAI(game) ? 'ADVANCE' : 'CONTINUE')) return false
      continueReward(game)
      return true
    case 'GAME_OVER': return false
  }
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.revision !== state.revision) return state
  const revision = state.revision + 1
  if (action.type === 'RESTART') {
    return { ...createGame(state.config, state.seed + SEED_STEP), revision }
  }
  if (state.paused) return action.type === 'RESUME' ? { ...state, paused: false, revision } : state
  if (action.type === 'PAUSE' && state.phase !== 'GAME_OVER') {
    return { ...state, paused: true, revision }
  }

  // Only the private draft and its players are mutated. Ownership and
  // question history are replaced on write, so prior snapshots stay valid.
  const next: GameState = {
    ...state,
    players: [{ ...state.players[0] }, { ...state.players[1] }],
    revision,
  }
  return play(next, action) ? next : state
}
