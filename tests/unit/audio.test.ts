import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class Utterance {
  lang = ''
  rate = 1
  volume = 1
  voice?: SpeechSynthesisVoice
  onstart?: () => void
  onend?: () => void
  onerror?: () => void

  constructor(public text: string) {}
}

const mandarin = { lang: 'zh-CN', name: '普通话', localService: true }
const english = { lang: 'en-US', name: 'English', localService: true }
const synth = {
  getVoices: vi.fn(() => [mandarin]),
  speak: vi.fn((_utterance: Utterance) => {}),
  cancel: vi.fn(),
  resume: vi.fn(),
}
let audio: typeof import('../../src/game/audio').audio

beforeEach(async () => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.stubGlobal('window', { speechSynthesis: synth, SpeechSynthesisUtterance: Utterance })
  audio = (await import('../../src/game/audio')).audio
})

afterEach(() => {
  audio.stop()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Mandarin guidance', () => {
  it('waits for a gesture, prefers local Mandarin and reads counting steps faster', async () => {
    synth.getVoices.mockReturnValue([
      english, { ...mandarin, lang: 'zh-TW' }, { ...mandarin, localService: false }, mandarin,
    ])
    audio.configure({ voice: true, effects: false, music: false, volume: 0.45 })
    expect(audio.hasVoice()).toBe(true)
    await audio.speak('开始')
    expect(synth.speak).not.toHaveBeenCalled()
    audio.unlock()
    const question = audio.speak('有几个苹果？')
    const first = synth.speak.mock.calls[0][0]
    expect(first).toMatchObject({ text: '有几个苹果？', lang: 'zh-CN', volume: 0.45, voice: mandarin })
    first.onend!()
    await question
    const count = audio.speak('三')
    const second = synth.speak.mock.calls[1][0]
    expect(second.rate).toBeGreaterThan(first.rate)
    second.onend!()
    await count
    expect(vi.getTimerCount()).toBe(0)
  })

  it('skips unavailable or non-Mandarin voices and retries when voices load', async () => {
    synth.getVoices.mockReturnValue([])
    audio.unlock()
    await audio.speak('一')
    synth.getVoices.mockReturnValue([english, { ...mandarin, lang: 'zh-HK', name: '粵語' }])
    expect(audio.hasVoice()).toBe(false)
    await audio.speak('二')
    expect(synth.speak).not.toHaveBeenCalled()
    synth.getVoices.mockReturnValue([{ ...mandarin, lang: 'zh_Hans_CN' }])
    expect(audio.hasVoice()).toBe(true)
    const result = audio.speak('三')
    synth.speak.mock.calls[0][0].onerror!()
    await result
    expect(vi.getTimerCount()).toBe(0)
  })

  it('settles the previous promise even if cancel omits or delays browser callbacks', async () => {
    audio.unlock()
    const previous = audio.speak('掷骰子')
    const done = vi.fn()
    const next = audio.speak('走三步').then(done)
    await previous
    expect(synth.cancel).toHaveBeenCalledOnce()
    const stale = synth.speak.mock.calls[0][0]
    stale.onstart!()
    stale.onerror!()
    stale.onend!()
    await Promise.resolve()
    expect(done).not.toHaveBeenCalled()
    audio.stop()
    await next
    expect(synth.cancel).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cancels immediately on mute and applies the new volume on replay', async () => {
    audio.unlock()
    const phrase = audio.speak('轮到你啦')
    audio.configure({ voice: false, effects: true, music: false, volume: 0.4 })
    await phrase
    await audio.speak('轮到你啦')
    audio.configure({ voice: true, effects: true, music: false, volume: 0 })
    await audio.speak('轮到你啦')
    expect(synth.speak).toHaveBeenCalledOnce()
    audio.configure({ voice: true, effects: true, music: false, volume: 2 })
    const replay = audio.speak('轮到你啦')
    expect(synth.speak.mock.calls[1][0].volume).toBe(1)
    synth.speak.mock.calls[1][0].onend!()
    await replay
  })

  it('resumes a speech service left paused by a background transition', async () => {
    vi.stubGlobal('window', { speechSynthesis: { ...synth, paused: true }, SpeechSynthesisUtterance: Utterance })
    audio.unlock()
    const phrase = audio.speak('继续游戏')
    expect(synth.resume).toHaveBeenCalledOnce()
    synth.speak.mock.calls[0][0].onend!()
    await phrase
  })

  it('reads the latest prompt when voices load and waits for it to finish', async () => {
    const speechSynthesis = Object.assign(new EventTarget(), synth)
    vi.stubGlobal('window', { speechSynthesis, SpeechSynthesisUtterance: Utterance })
    synth.getVoices.mockReturnValue([])
    audio.unlock()
    const home = audio.speak('欢迎来到奇妙乐园')
    const done = vi.fn()
    const choice = audio.speak('你选了小兔子').then(done)
    await home
    synth.getVoices.mockReturnValue([mandarin])
    speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    await Promise.resolve()
    expect(synth.speak).toHaveBeenCalledOnce()
    expect(synth.speak.mock.calls[0][0].text).toBe('你选了小兔子')
    expect(done).not.toHaveBeenCalled()
    synth.speak.mock.calls[0][0].onend!()
    await choice
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the first prompt pending when English loads before Mandarin', async () => {
    const speechSynthesis = Object.assign(new EventTarget(), synth)
    vi.stubGlobal('window', { speechSynthesis, SpeechSynthesisUtterance: Utterance })
    synth.getVoices.mockReturnValue([english])
    audio.unlock()
    const prompt = audio.speak('欢迎来到奇妙乐园')

    expect(synth.speak).not.toHaveBeenCalled()
    synth.getVoices.mockReturnValue([english, mandarin])
    speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    expect(synth.speak).toHaveBeenCalledOnce()
    expect(synth.speak.mock.calls[0][0]).toMatchObject({ text: '欢迎来到奇妙乐园', voice: mandarin })
    synth.speak.mock.calls[0][0].onend!()
    await prompt
    expect(vi.getTimerCount()).toBe(0)
  })

  it('only waits once when voice discovery stalls and permits later replay', async () => {
    const speechSynthesis = Object.assign(new EventTarget(), synth)
    vi.stubGlobal('window', { speechSynthesis, SpeechSynthesisUtterance: Utterance })
    synth.getVoices.mockReturnValue([])
    audio.unlock()
    const phrase = audio.speak('一起走两步')
    vi.advanceTimersByTime(800)
    await phrase
    await audio.speak('一')
    synth.getVoices.mockReturnValue([mandarin])
    speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    expect(synth.speak).not.toHaveBeenCalled()
    const replay = audio.speak('二')
    synth.speak.mock.calls[0][0].onend!()
    await replay
    expect(vi.getTimerCount()).toBe(0)
  })

  it('resolves if the platform throws or exposes neither audio API', async () => {
    audio.unlock()
    synth.speak.mockImplementationOnce(() => { throw new Error('unavailable') })
    synth.cancel.mockImplementationOnce(() => { throw new Error('unavailable') })
    await audio.speak('一')
    expect(vi.getTimerCount()).toBe(0)
    vi.stubGlobal('window', {})
    expect(audio.hasVoice()).toBe(false)
    audio.unlock()
    await audio.speak('二')
    audio.play('chest')
  })

  it('handles missing startup and completion events without holding up a turn', async () => {
    audio.unlock()
    const step = audio.speak('1')
    vi.advanceTimersByTime(1500)
    await step
    const phrase = audio.speak('你得到了两枚金币！')
    synth.speak.mock.calls[1][0].onstart!()
    vi.advanceTimersByTime(20000)
    await phrase
    expect(synth.cancel).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })
})

function mockAudioOutput() {
  const start = vi.fn()
  const stop = vi.fn()
  const parameter = {
    value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
  }
  const connect = vi.fn()
  const createGain = vi.fn(() => ({ gain: { ...parameter }, connect }))
  const createOscillator = () => ({ frequency: parameter, connect, start, stop })
  const context = { state: 'running', currentTime: 1, createGain, createOscillator, resume: vi.fn(async () => {}) }
  const AudioContext = vi.fn(class { constructor() { return context } })
  vi.stubGlobal('window', { AudioContext })
  return { AudioContext, createGain, start, stop, context }
}

it('plays a pending tap when Web Audio resumes and discards muted or outdated effects', async () => {
  const { context, start } = mockAudioOutput()
  audio.configure({ voice: false, effects: true, music: false, volume: 1 })
  context.state = 'suspended'
  audio.unlock()
  audio.play('tap')
  expect(start).not.toHaveBeenCalled()
  context.state = 'running'
  await Promise.resolve()
  expect(start).toHaveBeenCalledOnce()

  context.state = 'suspended'
  audio.unlock()
  audio.play('roll')
  vi.advanceTimersByTime(1000)
  context.state = 'running'
  await Promise.resolve()
  expect(start).toHaveBeenCalledOnce()

  context.state = 'suspended'
  audio.unlock()
  audio.play('coin')
  audio.configure({ voice: false, effects: false, music: false, volume: 1 })
  context.state = 'running'
  await Promise.resolve()
  expect(start).toHaveBeenCalledOnce()
})

it('uses one Web Audio output and controls effects independently from speech', () => {
  const { AudioContext, createGain, start, stop } = mockAudioOutput()
  audio.configure({ voice: false, effects: true, music: false, volume: 0.7 })
  audio.play('tap')
  expect(AudioContext).not.toHaveBeenCalled()
  audio.unlock()
  audio.unlock()
  expect(AudioContext).toHaveBeenCalledOnce()
  const master = createGain.mock.results[0].value
  expect(master.gain.value).toBe(0.7)
  for (const sound of ['tap', 'step', 'roll', 'coin', 'correct', 'hint', 'win', 'chest', 'purchase', 'visit', 'wrong', 'star', 'rest'] as const) {
    start.mockClear()
    stop.mockClear()
    audio.play(sound)
    expect(start).toHaveBeenCalled()
    expect(stop.mock.calls).toHaveLength(start.mock.calls.length)
  }
  audio.configure({ voice: true, effects: false, music: false, volume: 0.7 })
  expect(master.gain.value).toBe(0)
  start.mockClear()
  audio.play('tap')
  expect(start).not.toHaveBeenCalled()
})

it('plays a quiet loop only when music is enabled and stops scheduled notes when disabled', () => {
  const { AudioContext, createGain, start, stop } = mockAudioOutput()
  audio.configure({ voice: false, effects: false, music: true, volume: 0.6 })
  audio.unlock()

  expect(AudioContext).toHaveBeenCalledOnce()
  expect(createGain.mock.calls.length).toBeGreaterThan(2)
  const effects = createGain.mock.results[0].value
  const music = createGain.mock.results[1].value
  expect(effects.gain.value).toBe(0)
  expect(music.gain.value).toBeCloseTo(0.18)
  expect(start.mock.calls.length).toBeGreaterThan(40)

  const scheduledNotes = start.mock.calls.length
  const scheduledStops = stop.mock.calls.length
  audio.configure({ voice: false, effects: false, music: false, volume: 0.6 })
  expect(music.gain.value).toBe(0)
  expect(stop.mock.calls.length).toBeGreaterThan(scheduledStops)
  vi.advanceTimersByTime(25_000)
  expect(start).toHaveBeenCalledTimes(scheduledNotes)
})
