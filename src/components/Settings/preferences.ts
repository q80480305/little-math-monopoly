import { CHARACTERS, type Character, type Laps } from '../../game/engine/gameState'
import type { Difficulty } from '../../game/math'

export interface Preferences {
  voice: boolean
  effects: boolean
  volume: number
  volumeBeforeMute?: number
  difficulty: Difficulty
  character: Character
  laps: Laps
}

const storageKey = 'little-math.preferences.v1'

export const defaultPreferences: Preferences = {
  voice: true,
  effects: true,
  volume: 0.8,
  difficulty: 'easy',
  character: 'rabbit',
  laps: 1,
}

export function loadPreferences(): Preferences {
  const prefs = { ...defaultPreferences }
  try {
    const json = localStorage.getItem(storageKey)
    if (!json) return prefs
    const stored = JSON.parse(json)
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return prefs

    // Older saves may be missing individual fields.
    const { voice, effects, volume, volumeBeforeMute, difficulty, character, laps } = stored
    if (typeof voice === 'boolean') prefs.voice = voice
    if (typeof effects === 'boolean') prefs.effects = effects
    if (typeof volume === 'number' && volume >= 0 && volume <= 1) prefs.volume = volume
    if (volume === 0 && typeof volumeBeforeMute === 'number' && volumeBeforeMute > 0 && volumeBeforeMute <= 1) {
      prefs.volumeBeforeMute = volumeBeforeMute
    }
    if (difficulty === 'easy' || difficulty === 'normal' || difficulty === 'advanced') prefs.difficulty = difficulty
    if (CHARACTERS.includes(character)) prefs.character = character
    if (laps === 1 || laps === 2 || laps === 3) prefs.laps = laps
  } catch {
    // A corrupt value or blocked storage should still allow a fresh game.
  }
  return prefs
}

export function savePreferences(prefs: Preferences): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(prefs))
    return true
  } catch {
    return false
  }
}

export function clearPreferences(): void {
  try {
    localStorage.removeItem(storageKey)
  } catch {
    // The caller can still reset the current session in memory.
  }
}
