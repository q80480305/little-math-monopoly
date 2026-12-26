const beatsPerMinute = 96
const beatsPerPhrase = 32
const beatLength = 60 / beatsPerMinute
const phraseLength = beatsPerPhrase * beatLength

const melody: readonly (readonly [beat: number, pitch: number, length: number])[] = [
  [0, 72, 0.75], [1, 76, 0.5], [1.5, 79, 1], [3, 76, 0.5], [3.5, 74, 0.5],
  [4, 72, 0.5], [4.5, 69, 0.5], [5, 72, 0.5], [6, 77, 1], [7, 76, 0.5], [7.5, 72, 0.5],
  [8, 69, 0.5], [8.5, 72, 0.5], [9, 76, 1], [11, 79, 0.5], [11.5, 76, 0.5],
  [12, 74, 0.5], [12.5, 71, 0.5], [13, 74, 0.5], [14, 79, 1], [15, 76, 0.5], [15.5, 74, 0.5],
  [16, 72, 0.5], [16.5, 76, 0.5], [17, 79, 0.5], [18, 84, 1], [19, 79, 0.5], [19.5, 76, 0.5],
  [20, 74, 0.5], [20.5, 77, 0.5], [21, 81, 1], [23, 77, 0.5], [23.5, 74, 0.5],
  [24, 71, 0.5], [24.5, 74, 0.5], [25, 79, 1], [27, 81, 0.5], [27.5, 79, 0.5],
  [28, 76, 0.5], [28.5, 79, 0.5], [29, 84, 1.25], [30.5, 79, 0.5], [31, 76, 0.5], [31.5, 72, 0.5],
]

const chords = [
  [60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62],
  [60, 64, 67], [50, 53, 57], [55, 59, 62], [48, 52, 55],
] as const

function frequency(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12)
}

function playNote(
  context: AudioContext,
  destination: AudioNode,
  pitch: number,
  start: number,
  duration: number,
  level: number,
  type: OscillatorType,
  activeNotes: Set<OscillatorNode>,
): void {
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  const end = start + duration
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency(pitch), start)
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(level, start + Math.min(0.035, duration / 5))
  envelope.gain.exponentialRampToValueAtTime(0.0001, end)
  oscillator.connect(envelope)
  envelope.connect(destination)
  activeNotes.add(oscillator)
  oscillator.onended = () => activeNotes.delete(oscillator)
  oscillator.start(start)
  oscillator.stop(end + 0.015)
}

function schedulePhrase(
  context: AudioContext,
  destination: AudioNode,
  start: number,
  activeNotes: Set<OscillatorNode>,
): void {
  for (const [beat, pitch, length] of melody) {
    playNote(context, destination, pitch, start + beat * beatLength, length * beatLength, 0.19, 'triangle', activeNotes)
  }

  chords.forEach((chord, bar) => {
    const barStart = start + bar * 4 * beatLength
    playNote(context, destination, chord[0] - 12, barStart, 1.8 * beatLength, 0.09, 'sine', activeNotes)
    playNote(context, destination, chord[0] - 12, barStart + 2 * beatLength, 1.8 * beatLength, 0.065, 'sine', activeNotes)
    for (let beat = 0; beat < 4; beat++) {
      const note = chord[beat % chord.length] + (beat === 3 ? 12 : 0)
      playNote(context, destination, note, barStart + beat * beatLength, 0.38 * beatLength, 0.045, 'sine', activeNotes)
    }
  })
}

export function startBackgroundMusic(context: AudioContext, destination: AudioNode): () => void {
  let active = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let nextPhrase = 0
  const activeNotes = new Set<OscillatorNode>()

  function scheduleNextPhrase(): void {
    if (!active) return
    try {
      const start = Math.max(context.currentTime + 0.05, nextPhrase)
      schedulePhrase(context, destination, start, activeNotes)
      nextPhrase = start + phraseLength
      const untilNext = (nextPhrase - context.currentTime - 1) * 1000
      timer = setTimeout(scheduleNextPhrase, Math.max(100, untilNext))
    } catch {
      timer = setTimeout(scheduleNextPhrase, 1000)
    }
  }

  scheduleNextPhrase()
  return () => {
    active = false
    if (timer) clearTimeout(timer)
    for (const oscillator of activeNotes) {
      try {
        oscillator.stop(context.currentTime + 0.01)
      } catch {
        // A note may have ended while the audio device was changing.
      }
    }
    activeNotes.clear()
  }
}
