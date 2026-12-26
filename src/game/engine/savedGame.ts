import { isMathProblem } from '../math'
import { BOARD } from './boardConfig'
import { COIN_LIMIT, HISTORY_LIMIT, isAI, needsParkChallenge, reachedGoal } from './gameEngine'
import { CHARACTERS, type Character, type GameConfig, type GameState, type Player } from './gameState'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

function validConfig(config: unknown): config is GameConfig {
  if (!record(config)) return false
  const { mode, difficulty, characters, laps } = config
  return (mode === 'solo' || mode === 'family') && integer(laps, 1, 3)
    && (difficulty === 'easy' || difficulty === 'normal' || difficulty === 'advanced')
    && Array.isArray(characters) && characters.length === 2
    && CHARACTERS.includes(characters[0]) && CHARACTERS.includes(characters[1])
}

function validPlayer(player: unknown, character: Character): player is Player {
  return record(player) && player.character === character
    && integer(player.position, 0, BOARD.length - 1) && integer(player.laps)
    && integer(player.coins, 0, COIN_LIMIT) && integer(player.stars) && integer(player.solved)
}

function validOwners(owners: unknown): boolean {
  return record(owners) && Object.entries(owners).every(([index, owner]) =>
    String(Number(index)) === index && BOARD[Number(index)]?.kind === 'shop' && (owner === 0 || owner === 1),
  )
}

function validReward(game: GameState): boolean {
  const { active, players, reward, problem, steps, roll } = game
  if (!record(reward) || !Array.isArray(reward.changes)) return false
  const { kind, changes } = reward
  if (changes.length !== (kind === 'visit' ? 2 : 1)) return false
  for (const [i, change] of changes.entries()) {
    if (!record(change) || change.player !== (i === 0 ? active : 1 - active)) return false
    const player = players[change.player]
    if (!integer(change.coinsBefore, 0, COIN_LIMIT) || change.coinsAfter !== player.coins
      || !integer(change.starsBefore, 0, player.stars) || change.starsAfter !== player.stars
      || !integer(change.overflow, 0, player.stars - change.starsBefore)) return false
  }

  const player = players[active]
  const tile = BOARD[player.position]
  const owner = game.owners[tile.index]
  if (steps === 0) return false
  if (steps < roll && kind !== 'start') {
    // A correct answer has already increased the player's solved count.
    if (kind !== 'math' || !player.solved || !needsParkChallenge(game, player.solved - 1)) return false
  }
  if (Boolean(problem) !== (kind === 'help' || ((kind === 'math' || kind === 'lucky' || kind === 'rest') && !isAI(game)))) return false
  switch (kind) {
    case 'help': return tile.kind === 'shop' && owner === undefined && !isAI(game)
    case 'income':
    case 'purchase': return tile.kind === 'shop' && owner === active
    case 'visit': return tile.kind === 'shop' && owner === 1 - active
    case 'freeVisit': return tile.kind === 'shop' && (owner === 1 - active || owner === undefined)
    case 'math': return tile.kind === 'math' || tile.kind === 'park'
    case 'lucky':
    case 'rest': return tile.kind === kind
    case 'start':
    case 'treasure':
    case 'park': return tile.kind === kind
    default: return false
  }
}

function validPhase(game: GameState): boolean {
  const { phase, roll, steps, problem, reward, active, players } = game
  if (phase !== 'REWARD' && reward !== null) return false
  if (phase !== 'REWARD' && phase !== 'MATH_CHALLENGE' && phase !== 'SHOP_PURCHASE_CHALLENGE' && problem !== null) return false
  const player = players[active]
  const tile = BOARD[player.position]
  const openShop = tile.kind === 'shop' && game.owners[tile.index] === undefined
  switch (phase) {
    case 'READY': return !isAI(game) && roll === 0
    case 'AI_TURN': return isAI(game) && roll === 0
    case 'ROLLING_DICE': return roll > 0 && steps === 0
    case 'MOVING': return roll > 0
    case 'TILE_EVENT': return !isAI(game) && openShop && roll > 0 && steps === roll
    case 'MATH_CHALLENGE':
      if (isAI(game) || !problem || steps === 0) return false
      if (steps < roll) return needsParkChallenge(game, player.solved)
      return tile.kind === 'math' || tile.kind === 'park' || tile.kind === 'lucky' || tile.kind === 'rest' || openShop
    case 'SHOP_PURCHASE_CHALLENGE':
      return !isAI(game) && Boolean(problem) && roll > 0 && steps === roll && openShop
    case 'REWARD': return validReward(game)
    case 'GAME_OVER': return !game.paused && roll === 0 && reachedGoal(game)
    default: return false
  }
}

/** Validate both the JSON fields and the pending interaction before resuming timers. */
export function isGameState(value: unknown): value is GameState {
  if (!record(value) || value.version !== 1 || !validConfig(value.config)) return false
  const { config, players, problem, recentKeys, roll } = value
  if (!Array.isArray(players) || players.length !== 2
    || !validPlayer(players[0], config.characters[0]) || !validPlayer(players[1], config.characters[1])
    || !validOwners(value.owners) || !integer(value.active, 0, 1) || !integer(value.turn, 1)
    || typeof value.paused !== 'boolean' || !integer(value.revision) || !integer(value.seed, 0, 0xffffffff)
    || !integer(roll, 0, config.difficulty === 'easy' ? 3 : 6) || !integer(value.steps, 0, roll)
    || !integer(value.attempts) || !Array.isArray(recentKeys) || recentKeys.length > HISTORY_LIMIT
    || !recentKeys.every(key => typeof key === 'string')) return false
  if (problem !== null) {
    const player = players[value.active]
    const tile = BOARD[player.position]
    const pendingShopHelp = (value.phase === 'MATH_CHALLENGE'
      || (value.phase === 'REWARD' && record(value.reward) && value.reward.kind === 'help'))
      && tile.kind === 'shop' && (value.owners as Record<string, unknown>)[tile.index] === undefined
    const pendingPurchaseQuestion = value.phase === 'SHOP_PURCHASE_CHALLENGE'
      && tile.kind === 'shop' && (value.owners as Record<string, unknown>)[tile.index] === undefined
    if (!isMathProblem(problem) || problem.difficulty !== config.difficulty
      || (!pendingShopHelp && !pendingPurchaseQuestion && problem.key !== recentKeys.at(-1))) return false
  } else if (value.attempts !== 0) return false
  return validPhase(value as unknown as GameState)
}
