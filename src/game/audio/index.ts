import { hasVoice, speakMandarin, stopSpeech } from './speechManager'
import { playEffect, setEffectVolume, unlockEffects, type Sound } from './soundManager'

interface AudioSettings {
  voice: boolean
  effects: boolean
  volume: number
}

let unlocked = false
let speechVolume = 0.8
let effectVolume = 0.8

export const audio = {
  configure(settings: AudioSettings): void {
    const volume = Number.isFinite(settings.volume) ? Math.max(0, Math.min(1, settings.volume)) : 0
    speechVolume = settings.voice ? volume : 0
    effectVolume = settings.effects ? volume : 0
    if (!speechVolume) stopSpeech()
    setEffectVolume(effectVolume)
  },

  unlock(): void {
    if (!unlocked) hasVoice() // Start loading the browser's voice list on first interaction.
    unlocked = true
    unlockEffects(effectVolume)
  },

  speak(text: string): Promise<void> {
    return unlocked ? speakMandarin(text, speechVolume) : Promise.resolve()
  },

  play(sound: Sound): void {
    if (unlocked) playEffect(sound, effectVolume)
  },

  stop: stopSpeech,
  hasVoice,
}
