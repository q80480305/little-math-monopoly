import { House, Play, RotateCcw } from 'lucide-react'
import { useEffect, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent } from 'react'
import { GameBoard } from './components/GameBoard'
import { AdventureChallenge, type AdventureScene } from './components/AdventureChallenge/AdventureChallenge'
import { MathChallenge } from './components/MathChallenge/MathChallenge'
import { CharacterSelect, DifficultySelect, Home, Result } from './components/Screens'
import { clearPreferences, defaultPreferences, loadPreferences, savePreferences, Settings, type Preferences } from './components/Settings'
import { getEventSpeech, TileEvent } from './components/TileEvent/TileEvent'
import { characterNames, itemArt, scenes } from './game/assets/assetManifest'
import { audio } from './game/audio'
import { BOARD, CHARACTERS, createGame, gameReducer, isAI, type Character, type GameAction, type GameCommand, type GameState, type Mode } from './game/engine'
import type { Difficulty } from './game/math'
import { loadGame, saveGame } from './game/storage'

type Screen = 'home' | 'characters' | 'difficulty' | 'game'
type SettingsKind = 'parent' | 'audio'

type Action = GameAction | { type: 'OPEN'; game: GameState } | { type: 'CLEAR' }

function reducer(game: GameState | null, action: Action): GameState | null {
  if (action.type === 'OPEN') return action.game
  if (action.type === 'CLEAR') return null
  return game ? gameReducer(game, action) : null
}

function restore(): GameState | null {
  const game = loadGame()
  return game && game.phase !== 'GAME_OVER' ? { ...game, paused: true } : game
}

const countWords = ['', '一', '二', '三', '四', '五', '六']
const difficultySpeech: Record<Difficulty, string> = {
  easy: '一起练习五以内的数数和加减法。',
  normal: '一起练习十二以内的加减法。',
  advanced: '一起找规律，挑战二十以内的进阶题。',
}

function speak(text: string) {
  void audio.speak(text)
}

function listenForVoices(refresh: () => void) {
  try {
    const speech = window.speechSynthesis
    speech?.addEventListener?.('voiceschanged', refresh)
    return () => speech?.removeEventListener?.('voiceschanged', refresh)
  } catch {
    // Embedded browsers may deny access to the speech service.
    return () => {}
  }
}

// Each clock belongs to one committed game state. Advancing that state or
// leaving the board cancels the callback, even during an in-progress speech.
function useTurnClock(game: GameState | null, dispatch: (action: GameAction) => void, intro: string) {
  useEffect(() => {
    if (!game || game.paused) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ai = isAI(game)
    const player = game.players[game.active]
    let timer: ReturnType<typeof setTimeout> | undefined
    let live = true
    const next = (delay: number) => {
      if (live) timer = setTimeout(() => dispatch({ type: 'ADVANCE', revision: game.revision }), delay)
    }

    switch (game.phase) {
      case 'READY':
        speak((game.turn === 1 ? intro : '') + '轮到' + characterNames[player.character] + '啦！点骰子，出发吧。')
        break
      case 'AI_TURN':
        next(reduced ? 220 : 540)
        break
      case 'ROLLING_DICE':
        audio.play('roll')
        next(reduced ? 160 : 710)
        break
      case 'MOVING':
        if (game.steps) audio.play('step')
        if (ai) {
          next(reduced ? 130 : 350)
          break
        }
        if (game.steps === 0) {
          void audio.speak('掷到了' + countWords[game.roll] + '点！一起走' + countWords[game.roll] + '步。').then(() => next(reduced ? 150 : 440))
        } else {
          void audio.speak(countWords[game.steps]).then(() => next(reduced ? 95 : 330))
        }
        break
      case 'TILE_EVENT':
        speak(getEventSpeech(game))
        break
      case 'MATH_CHALLENGE':
      case 'SHOP_PURCHASE_CHALLENGE':
        if (game.attempts) audio.play('wrong')
        speak(game.attempts ? game.problem!.hint : game.problem!.speech)
        break
      case 'REWARD':
        if (game.reward?.kind === 'treasure') audio.play('chest')
        else if (game.reward?.kind === 'purchase') audio.play('purchase')
        else if (game.reward?.kind === 'park') audio.play('star')
        else if (game.reward?.kind === 'rest') audio.play('rest')
        else if (game.reward?.kind === 'math' || game.reward?.kind === 'help') audio.play('correct')
        else if (game.reward?.kind === 'visit' || game.reward?.kind === 'freeVisit') audio.play('visit')
        else audio.play('coin')
        if (ai) {
          const minimumEnd = performance.now() + (reduced ? 450 : 1350)
          void audio.speak(getEventSpeech(game)).then(() => next(Math.max(0, minimumEnd - performance.now())))
        } else speak(getEventSpeech(game))
        break
      case 'GAME_OVER':
        audio.play('win')
        speak('闯关完成啦！你走完了乐园地图，带回好多收获。给自己鼓鼓掌！')
        break
    }
    return () => {
      live = false
      clearTimeout(timer)
      audio.stop()
    }
  }, [game, dispatch, intro])
}

export function App() {
  const [game, dispatch] = useReducer(reducer, null, restore)
  const [screen, setScreen] = useState<Screen>(game ? 'game' : 'home')
  const [mode, setMode] = useState<Mode>('solo')
  const [selected, setSelected] = useState<Character[]>([])
  const [prefs, setPrefs] = useState(loadPreferences)
  const hasVoice = useSyncExternalStore(listenForVoices, audio.hasVoice)
  const voiceAvailable = hasVoice && prefs.voice && prefs.volume > 0
  const muted = !prefs.volume || (!prefs.voice && !prefs.effects && !prefs.music)
  const [settings, setSettings] = useState<SettingsKind | null>(null)
  const [pausedForAudio, setPausedForAudio] = useState(false)
  const [intro, setIntro] = useState('')
  const lastTap = useRef<{ button: Element; x: number; y: number; time: number } | null>(null)
  const inGame = screen === 'game' ? game : null

  useEffect(() => { saveGame(game) }, [game])
  useEffect(() => { audio.configure(prefs) }, [prefs])
  useTurnClock(inGame, dispatch, intro)

  function gesture() {
    audio.unlock()
    audio.play('tap')
  }

  function send(command: GameCommand) {
    if (game) dispatch({ ...command, revision: game.revision })
  }

  // A second tap in the same spot may hit the new dialog underneath the old
  // button. Independent actions (including pause and resume) stay responsive.
  function guardDoubleTap(event: MouseEvent<HTMLElement>) {
    if (event.detail === 0 || !(event.target instanceof Element)) return
    const button = event.target.closest('button')
    if (!button) return
    const { clientX: x, clientY: y, timeStamp: time } = event
    const previous = lastTap.current
    if (previous && !previous.button.isConnected && time - previous.time < 320 &&
        Math.hypot(x - previous.x, y - previous.y) < 14) {
      event.stopPropagation()
      return
    }
    lastTap.current = { button, x, y, time }
  }

  function changePrefs(updated: Preferences) {
    setPrefs(updated)
    savePreferences(updated)
    audio.configure(updated)
    audio.unlock()
  }

  function start(nextMode: Mode) {
    gesture()
    setMode(nextMode)
    setSelected([])
    setScreen('characters')
    speak(nextMode === 'family' ? '欢迎来到奇妙乐园！请第一位选角色。' : '欢迎来到奇妙乐园！挑一个你喜欢的角色。')
  }

  function pick(character: Character) {
    if (selected.includes(character)) return
    gesture()
    const choices = [...selected, character]
    setSelected(choices)
    if (mode === 'family' && choices.length === 1) {
      speak('你选了' + characterNames[character] + '。请第二位选角色。')
    } else {
      setScreen('difficulty')
      speak('选好了，' + characterNames[character] + '准备出发啦！再选一个数学挑战。')
    }
  }

  function begin(difficulty: Difficulty) {
    const first = selected[0] ?? prefs.character
    const second = mode === 'family' ? selected[1] ?? CHARACTERS.find(character => character !== first)! : first
    gesture()
    changePrefs({
      ...prefs,
      character: first,
      secondCharacter: mode === 'family' ? second : prefs.secondCharacter,
      difficulty,
    })
    setIntro(difficultySpeech[difficulty])
    dispatch({ type: 'OPEN', game: createGame({ characters: [first, second], mode, difficulty, laps: prefs.laps }) })
    setScreen('game')
  }

  function goHome() {
    gesture()
    audio.stop()
    setIntro('')
    if (finished) {
      dispatch({ type: 'CLEAR' })
      saveGame(null)
    }
    setScreen('home')
  }

  function openSettings(kind: SettingsKind) {
    gesture()
    audio.stop()
    setPausedForAudio(Boolean(inGame && !inGame.paused))
    if (inGame && !inGame.paused) send({ type: 'PAUSE' })
    setSettings(kind)
  }

  function closeSettings() {
    gesture()
    audio.stop()
    setSettings(null)
    if (pausedForAudio) send({ type: 'RESUME' })
    setPausedForAudio(false)
  }

  function resetData() {
    gesture()
    audio.stop()
    dispatch({ type: 'CLEAR' })
    saveGame(null)
    clearPreferences()
    setPrefs({ ...defaultPreferences })
    setSettings(null)
    setScreen('home')
  }

  const finished = inGame?.phase === 'GAME_OVER'
  const event = inGame && !inGame.paused && (inGame.phase === 'TILE_EVENT' || inGame.phase === 'REWARD') ? inGame : null
  const challenge = inGame && !inGame.paused
    && (inGame.phase === 'MATH_CHALLENGE' || inGame.phase === 'SHOP_PURCHASE_CHALLENGE') ? inGame.problem : null
  const adventureScene: AdventureScene | null = inGame && challenge
    ? (BOARD[inGame.players[inGame.active].position].kind === 'lucky' ? 'rainbow'
      : BOARD[inGame.players[inGame.active].position].kind === 'rest' ? 'forest' : null)
    : null
  const pause = Boolean(inGame?.paused && !settings)
  const preferredCharacter = selected.length === 0
    ? prefs.character ?? game?.config.characters[0]
    : mode === 'family' ? prefs.secondCharacter ?? game?.config.characters[1] : undefined
  // Vite's relative base is correct for asset URLs in markup, while CSS
  // resolves custom-property URLs from the emitted stylesheet directory.
  // Resolve once against the document so a deployed subdirectory keeps the
  // same park background as local development.
  const parkArtUrl = new URL(scenes.park, document.baseURI).href
  return <main className="park-app" data-scene={inGame && !finished ? 'board' : screen} onClickCapture={guardDoubleTap}
    style={{ '--park-art': 'url(' + parkArtUrl + ')' } as CSSProperties}>
    <div className="game-scene" inert={Boolean(settings) || pause}>
      {screen === 'home' && <Home hasSave={Boolean(game && game.phase !== 'GAME_OVER')}
        muted={muted} onStart={start}
        onLoad={() => { gesture(); setScreen('game') }} onSettings={openSettings} />}
      {screen === 'characters' && <CharacterSelect mode={mode} selected={selected} preferred={preferredCharacter} onPick={pick} onBack={goHome} />}
      {screen === 'difficulty' && <DifficultySelect preferred={prefs.difficulty} onPick={begin}
        onBack={() => { gesture(); setSelected([]); setScreen('characters'); speak('再选一次角色吧。') }} />}
      {inGame && finished && <Result game={inGame} onAgain={() => { gesture(); setIntro(''); send({ type: 'RESTART' }) }} onHome={goHome} />}
      {inGame && !finished && <GameBoard game={inGame} muted={muted}
        onPause={() => { gesture(); send({ type: 'PAUSE' }) }} onAudio={() => openSettings('audio')}
        onRoll={() => { gesture(); send({ type: 'ROLL' }) }} />}
    </div>
    {event && <div className="park-overlay event-overlay" data-ai={isAI(event)}>
      <div className="park-dialog" role="dialog" aria-label="地图事件">
        <TileEvent key={event.turn + ':' + event.phase + ':' + event.steps} game={event} voiceAvailable={voiceAvailable}
          onAction={action => { gesture(); dispatch(action) }} onReplay={() => { audio.unlock(); speak(getEventSpeech(event)) }} />
      </div>
    </div>}
    {challenge && <div className={'park-overlay event-overlay' + (adventureScene ? ' adventure-overlay' : '')}>
      <div className="park-dialog" role="dialog" aria-label="数学挑战">
        {adventureScene ? <AdventureChallenge scene={adventureScene} problem={challenge} attempts={game!.attempts} voiceAvailable={voiceAvailable}
          onAnswer={answer => { gesture(); send({ type: 'ANSWER', answer }) }}
          onReplay={() => { audio.unlock(); speak(challenge.speech) }}
          onHint={() => { audio.unlock(); audio.play('hint'); speak(challenge.hint) }} />
          : <MathChallenge key={challenge.key} problem={challenge} attempts={game!.attempts} voiceAvailable={voiceAvailable}
            onAnswer={answer => { gesture(); send({ type: 'ANSWER', answer }) }}
            onReplay={() => { audio.unlock(); speak(challenge.speech) }}
            onHint={() => { audio.unlock(); audio.play('hint'); speak(challenge.hint) }} />}
      </div>
    </div>}
    {pause && <div className="park-overlay" role="presentation">
      <section className="park-dialog pause-dialog" role="dialog" aria-modal="true" aria-label="游戏暂停">
        <img className="pause-art" src={itemArt.rest} alt="" />
        <h1>休息一下</h1>
        <button className="game-btn green" type="button" data-testid="resume" onClick={() => { gesture(); send({ type: 'RESUME' }) }}><Play fill="currentColor" />继续游戏</button>
        <div className="pause-actions">
          <button className="game-btn cream" type="button" data-testid="home" onClick={goHome}><House />回首页</button>
          <button className="game-btn cream" type="button" data-testid="restart" onClick={() => { gesture(); setIntro(''); send({ type: 'RESTART' }) }}><RotateCcw />重新开始</button>
        </div>
      </section>
    </div>}
    {settings && <div className="park-overlay" role="presentation"><div className="park-dialog" role="dialog" aria-modal="true" aria-label={settings === 'parent' ? '家长设置' : '声音设置'}>
      <Settings kind={settings} prefs={prefs} hasVoice={hasVoice} onChange={changePrefs} onClose={closeSettings} onReset={resetData} />
    </div></div>}
  </main>
}
