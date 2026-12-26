import { isGameState, withoutSoloNpc, type GameState } from './engine'

const key = 'little-math.game.v1'

export function loadGame(): GameState | null {
  try {
    const saved = localStorage.getItem(key)
    if (!saved) return null
    const game: unknown = JSON.parse(saved)
    return isGameState(game) ? withoutSoloNpc(game) : null
  } catch {
    return null
  }
}

export function saveGame(game: GameState | null) {
  try {
    if (game) localStorage.setItem(key, JSON.stringify(game))
    else localStorage.removeItem(key)
  } catch {
    // A browser can deny access to storage. The in-memory session still works.
  }
}
