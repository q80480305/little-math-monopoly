export type Sound = 'tap' | 'roll' | 'step' | 'coin' | 'correct' | 'hint' | 'win' | 'chest'

interface AudioOutput {
  context: AudioContext
  master: GainNode
  pending?: { sound: Sound; requestedAt: number }
}

let output: AudioOutput | undefined

export function setEffectVolume(volume: number): void {
  if (!output) return
  output.master.gain.value = volume
  if (!volume) output.pending = undefined
}

export function unlockEffects(volume: number): void {
  if (!volume || typeof window === 'undefined') return
  try {
    if (!output || output.context.state === 'closed') {
      const browser = window as Window & { webkitAudioContext?: typeof AudioContext }
      const Context = window.AudioContext ?? browser.webkitAudioContext
      if (!Context) return
      const context = new Context()
      const master = context.createGain()
      master.gain.value = volume
      master.connect(context.destination)
      output = { context, master }
    }
    if (output.context.state !== 'running') {
      // On WebKit the first tap can arrive before the context has resumed.
      // Keep only this gesture's latest effect, never a backlog of old steps.
      const session = output
      session.pending = undefined
      void session.context.resume().then(() => {
        if (session !== output || session.context.state !== 'running') return
        const pending = session.pending
        session.pending = undefined
        if (pending && performance.now() - pending.requestedAt < 500) playEffect(pending.sound, session.master.gain.value)
      }).catch(() => { /* Retry on the next gesture. */ })
    }
  } catch {
    // Audio output can be unavailable even when the constructor exists.
  }
}

export function playEffect(sound: Sound, volume: number): void {
  if (!volume) return
  if (!output || output.context.state === 'closed') unlockEffects(volume)
  if (!output) return
  if (output.context.state !== 'running') {
    output.pending = { sound, requestedAt: performance.now() }
    return
  }
  output.pending = undefined
  const { context, master } = output
  const now = context.currentTime

  function chirp(delay: number, duration: number, from: number, to: number, level: number, wave: OscillatorType = 'sine') {
    const start = now + delay
    const end = start + duration
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    oscillator.type = wave
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(to, end)
    envelope.gain.setValueAtTime(0, start)
    envelope.gain.linearRampToValueAtTime(level, start + 0.006)
    envelope.gain.exponentialRampToValueAtTime(0.0001, end)
    oscillator.connect(envelope)
    envelope.connect(master)
    oscillator.start(start)
    oscillator.stop(end)
  }

  try {
    switch (sound) {
      case 'tap':
        chirp(0, 0.085, 650, 370, 0.16)
        break
      case 'roll':
        // Short, uneven impacts slow down as the die settles.
        for (const [index, pitch] of [430, 315, 515, 390, 530, 320, 260].entries()) {
          const delay = index * 0.035 + index * index * 0.005
          chirp(delay, 0.065, pitch, 115, 0.18, 'triangle')
        }
        break
      case 'step':
        chirp(0, 0.105, 185, 365, 0.14)
        break
      case 'coin':
        chirp(0, 0.19, 1030, 1050, 0.12)
        chirp(0.065, 0.32, 1580, 1580, 0.095)
        break
      case 'correct':
        chirp(0, 0.15, 470, 740, 0.16)
        chirp(0.09, 0.36, 770, 1050, 0.14)
        break
      case 'hint':
        chirp(0, 0.32, 420, 495, 0.11)
        break
      case 'win':
        chirp(0, 0.42, 320, 1170, 0.15)
        chirp(0.13, 0.54, 570, 1380, 0.12)
        chirp(0.24, 0.6, 1420, 1480, 0.08)
        break
      case 'chest':
        chirp(0, 0.135, 220, 85, 0.25, 'triangle')
        chirp(0.1, 0.44, 530, 1490, 0.14)
        break
    }
  } catch {
    // A device or tab change can interrupt Web Audio during scheduling.
  }
}
