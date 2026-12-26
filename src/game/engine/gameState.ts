import type { Difficulty, MathProblem } from '../math'

export const CHARACTERS = ['rabbit', 'bear', 'cat', 'fox'] as const
export type Character = typeof CHARACTERS[number]
export type Mode = 'solo' | 'family'
export type PlayerId = 0 | 1
export type Laps = 1 | 2 | 3

export interface GameConfig {
  mode: Mode
  difficulty: Difficulty
  laps: Laps
  characters: [Character, Character]
}

export interface Player {
  character: Character
  position: number
  laps: number
  coins: number
  stars: number
  solved: number
}

export type Phase =
  | 'READY' | 'AI_TURN' | 'ROLLING_DICE' | 'MOVING'
  | 'TILE_EVENT' | 'MATH_CHALLENGE' | 'SHOP_PURCHASE_CHALLENGE' | 'REWARD' | 'GAME_OVER'

export type RewardKind =
  | 'start' | 'purchase' | 'income' | 'visit' | 'freeVisit'
  | 'lucky' | 'treasure' | 'park' | 'rest' | 'math' | 'help'

export interface BalanceChange {
  player: PlayerId
  coinsBefore: number
  coinsAfter: number
  starsBefore: number
  starsAfter: number
  overflow: number
}

export interface Reward {
  kind: RewardKind
  /** First entry is always the current player. A paid visit also credits the owner. */
  changes: BalanceChange[]
}

export interface GameState {
  version: 1
  config: GameConfig
  players: [Player, Player]
  /** Tile index -> player id. Unowned tiles have no entry. */
  owners: Partial<Record<number, PlayerId>>
  active: PlayerId
  turn: number
  phase: Phase
  paused: boolean
  /** In MOVING, steps=0 announces the roll, steps=roll shows the final hop before landing. */
  roll: number
  steps: number
  /** Retained during REWARD for positive feedback. */
  problem: MathProblem | null
  attempts: number
  recentKeys: string[]
  reward: Reward | null
  revision: number
  seed: number
}

export type GameCommand =
  | { type: 'ROLL' | 'ADVANCE' | 'PAUSE' | 'RESUME' | 'RESTART' }
  | { type: 'SKIP' | 'HELP' | 'CONTINUE' }
  | { type: 'ANSWER'; answer: number }

/** Bind at render time. Stale timers or repeated gestures cannot mutate a later phase. */
export type GameAction = GameCommand & { revision: number }
