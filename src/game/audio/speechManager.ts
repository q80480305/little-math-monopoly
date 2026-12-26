// Voice lists can be empty while the browser is loading them. Recheck on every
// request so a later replay can use a newly installed or newly loaded voice.
function mandarinVoice(): SpeechSynthesisVoice | undefined {
  try {
    if (typeof window === 'undefined' || !window.SpeechSynthesisUtterance) return
    const voices = window.speechSynthesis?.getVoices() ?? []
    let preferred: SpeechSynthesisVoice | undefined
    let bestScore = 0
    for (const voice of voices) {
      const lang = voice.lang.toLowerCase().replaceAll('_', '-')
      if (!/^(zh|cmn)(-hans|-hant)?(-cn|-sg|-tw)?$/.test(lang)) continue
      if (/\byue\b|cantonese|粤语|粵語|广东话|廣東話/i.test(voice.name)) continue
      const name = voice.name.toLowerCase()
      const naturalVoice = /natural|neural|online|enhanced|premium|xiaoxiao|xiaoyi|小晓|晓晓|普通话|mandarin|putonghua/.test(name)
      const score = (lang.endsWith('-cn') ? 6 : lang.endsWith('-sg') ? 3 : 1)
        + (voice.localService ? 2 : 0) + (naturalVoice ? 4 : 0)
      if (score > bestScore) {
        preferred = voice
        bestScore = score
      }
    }
    return preferred
  } catch {
    // Some embedded browsers expose the API but deny access to the service.
    return undefined
  }
}

export function hasVoice(): boolean {
  return Boolean(mandarinVoice())
}

let cancelCurrent: (() => void) | undefined
let voiceLoadExpired = false

export function stopSpeech(): void {
  cancelCurrent?.()
}

// Some browsers only begin discovering voices on the first user gesture.
// Give that first phrase a chance to play without delaying each step on a
// device that never provides a voice list.
function awaitFirstVoice(phrase: string, volume: number): Promise<void> {
  if (voiceLoadExpired || typeof window === 'undefined') return Promise.resolve()
  let synth: SpeechSynthesis
  try {
    synth = window.speechSynthesis
    if (!window.SpeechSynthesisUtterance || !synth?.addEventListener || mandarinVoice()) return Promise.resolve()
  } catch {
    return Promise.resolve()
  }

  return new Promise<void>(resolve => {
    const cleanup = () => {
      cancelCurrent = undefined
      clearTimeout(timer)
      try { synth.removeEventListener('voiceschanged', ready) } catch { /* Service disposed. */ }
    }
    const cancel = () => {
      cleanup()
      resolve()
    }
    const ready = () => {
      if (cancelCurrent !== cancel) return
      const voice = mandarinVoice()
      if (!voice) return
      cleanup()
      resolve(playVoice(phrase, volume, voice))
    }
    const timer = setTimeout(() => {
      voiceLoadExpired = true
      cancel()
    }, 750)
    cancelCurrent = cancel
    try { synth.addEventListener('voiceschanged', ready) } catch { cancel() }
  })
}

export function speakMandarin(text: string, volume: number): Promise<void> {
  stopSpeech()
  const phrase = text.trim()
  if (!phrase || !volume) return Promise.resolve()
  const voice = mandarinVoice()
  return voice ? playVoice(phrase, volume, voice) : awaitFirstVoice(phrase, volume)
}

function playVoice(phrase: string, volume: number, voice: SpeechSynthesisVoice): Promise<void> {
  return new Promise<void>(resolve => {
    let timer: ReturnType<typeof setTimeout>
    const finish = () => {
      if (cancelCurrent !== cancel) return
      cancelCurrent = undefined
      clearTimeout(timer)
      resolve()
    }
    const cancel = () => {
      // cancel() can omit end/error or fire them after the next phrase starts.
      if (cancelCurrent !== cancel) return
      finish()
      try {
        window.speechSynthesis.cancel()
      } catch {
        // The browser may already have disposed its speech service.
      }
    }
    cancelCurrent = cancel

    try {
      const counting = /^(?:[0-9零一二三四五六七八九十]|10)[。！!]?$/.test(phrase)
      const utterance = new window.SpeechSynthesisUtterance(phrase)
      utterance.lang = 'zh-CN'
      utterance.voice = voice
      utterance.volume = volume
      // A slower pace and a little brightness make Mandarin explanations easier
      // for young listeners to follow. Counting stays lively without rushing.
      utterance.rate = counting ? 1.0 : 0.82
      utterance.pitch = 1.08
      utterance.onend = finish
      utterance.onerror = finish
      // Bound both startup and playback if the platform fails to send events.
      timer = setTimeout(cancel, counting ? 1100 : 3000)
      utterance.onstart = () => {
        if (cancelCurrent !== cancel || counting) return
        clearTimeout(timer)
        timer = setTimeout(cancel, Math.min(20000, 2000 + phrase.length * 450))
      }
      // A background tab can leave the speech service paused on return.
      if (window.speechSynthesis.paused) window.speechSynthesis.resume()
      window.speechSynthesis.speak(utterance)
    } catch {
      cancel()
    }
  })
}
