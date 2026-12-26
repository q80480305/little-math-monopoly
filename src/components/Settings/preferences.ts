import { CHARACTERS, type Character, type Laps } from '../../game/engine/gameState'
import type { Difficulty } from '../../game/math'

export interface Preferences {
  voice: boolean
  effects: boolean
  music: boolean
  volume: number
  volumeBeforeMute?: number
  difficulty: Difficulty
  character?: Character
  secondCharacter?: Character
  laps: Laps
}

const storageKey = 'little-math.preferences.v1'

export const defaultPreferences: Preferences = {
  voice: true,
  effects: true,
  music: true,
  volume: 0.8,
  difficulty: 'easy',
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
    const { voice, effects, music, volume, volumeBeforeMute, difficulty, character, secondCharacter, laps } = stored
    if (typeof voice === 'boolean') prefs.voice = voice
    if (typeof effects === 'boolean') prefs.effects = effects
    if (typeof music === 'boolean') prefs.music = music
    if (typeof volume === 'number' && volume >= 0 && volume <= 1) prefs.volume = volume
    if (volume === 0 && typeof volumeBeforeMute === 'number' && volumeBeforeMute > 0 && volumeBeforeMute <= 1) {
      prefs.volumeBeforeMute = volumeBeforeMute
    }
    if (difficulty === 'easy' || difficulty === 'normal' || difficulty === 'advanced') prefs.difficulty = difficulty
    if (CHARACTERS.includes(character)) prefs.character = character
    if (CHARACTERS.includes(secondCharacter) && secondCharacter !== prefs.character) {
      prefs.secondCharacter = secondCharacter
    }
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
