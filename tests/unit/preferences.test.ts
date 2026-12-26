import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPreferences, defaultPreferences, loadPreferences, savePreferences, type Preferences } from '../../src/components/Settings'

const key = 'little-math.preferences.v1'
const stored = new Map<string, string>()

beforeEach(() => {
  stored.clear()
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => stored.get(name) ?? null,
    setItem: (name: string, value: string) => stored.set(name, value),
    removeItem: (name: string) => stored.delete(name),
  })
})

afterEach(() => vi.unstubAllGlobals())

describe('game preferences', () => {
  it('starts with sound, the beginner course, one lap and no characters selected', () => {
    expect(loadPreferences()).toStrictEqual({
      difficulty: 'easy', laps: 1, voice: true, effects: true, music: true, volume: 0.8,
    })
    expect(loadPreferences()).not.toBe(defaultPreferences)
  })

  it.each([0, 0.35, 1])('restores all switches and choices at volume %s', volume => {
    const prefs: Preferences = {
      voice: false, effects: false, music: false, volume, character: 'fox', secondCharacter: 'cat', difficulty: 'advanced', laps: 3,
    }
    expect(savePreferences(prefs)).toBe(true)
    expect(stored.has(key)).toBe(true)
    expect(loadPreferences()).toEqual(prefs)
  })

  it('keeps a rabbit selected in an older single-character save', () => {
    stored.set(key, JSON.stringify({ character: 'rabbit' }))
    expect(loadPreferences()).toStrictEqual({ ...defaultPreferences, character: 'rabbit' })
  })

  it.each(['fox', 'owl', null, 1])('ignores a duplicate or invalid second character (%s)', secondCharacter => {
    stored.set(key, JSON.stringify({ character: 'fox', secondCharacter }))
    expect(loadPreferences()).toStrictEqual({ ...defaultPreferences, character: 'fox' })
  })

  it('remembers an audible volume only while muted', () => {
    const muted = { ...defaultPreferences, volume: 0, volumeBeforeMute: 0.35 }
    expect(savePreferences(muted)).toBe(true)
    expect(loadPreferences()).toEqual(muted)
    stored.set(key, JSON.stringify({ ...muted, volume: 0.2 }))
    expect(loadPreferences()).toEqual({ ...defaultPreferences, volume: 0.2 })
  })

  it.each([undefined, 0, -1, 1.2, '0.35'])('keeps mute when the old volume is missing or invalid (%s)', volumeBeforeMute => {
    stored.set(key, JSON.stringify({ volume: 0, volumeBeforeMute, effects: false }))
    expect(loadPreferences()).toEqual({ ...defaultPreferences, volume: 0, effects: false })
  })

  it('keeps usable fields from older or damaged settings and ignores unknown keys', () => {
    stored.set(key, JSON.stringify({ character: 'cat', difficulty: 'normal', voice: false, volume: 0.15, extra: 123 }))
    expect(loadPreferences()).toEqual({ ...defaultPreferences, character: 'cat', difficulty: 'normal', voice: false, volume: 0.15 })
    stored.set(key, JSON.stringify({ character: 'owl', difficulty: 'hard', effects: 'yes', voice: 0, volume: -1, laps: 2 }))
    expect(loadPreferences()).toEqual({ ...defaultPreferences, laps: 2 })
    stored.set(key, JSON.stringify({ volume: 1.2, laps: '3' }))
    expect(loadPreferences()).toEqual(defaultPreferences)
  })

  it.each(['{oops', '[]', 'null', '42'])('handles invalid JSON or shape %s', json => {
    stored.set(key, json)
    expect(loadPreferences()).toEqual(defaultPreferences)
  })

  it('clears only the preference key', () => {
    stored.set('little-math.game.v1', 'saved game')
    savePreferences({ ...defaultPreferences, voice: false })
    clearPreferences()
    expect([...stored]).toEqual([['little-math.game.v1', 'saved game']])
    expect(loadPreferences()).toEqual(defaultPreferences)
  })

  it('handles browsers denying storage access', () => {
    const denied = () => { throw new Error('Storage denied') }
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied, removeItem: denied })
    expect(loadPreferences()).toEqual(defaultPreferences)
    expect(savePreferences(defaultPreferences)).toBe(false)
    expect(clearPreferences).not.toThrow()
  })
})
