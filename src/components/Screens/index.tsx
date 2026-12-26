import { ArrowLeft, Check, ChevronRight, House, Play, RotateCcw, Settings, UsersRound, Volume2, VolumeX } from 'lucide-react'
import { characterArt, characterNames, itemArt, shopArt } from '../../game/assets/assetManifest'
import { CHARACTERS, getShops, type Character, type GameState, type Mode, type PlayerId } from '../../game/engine'
import type { Difficulty } from '../../game/math'
import './Screens.css'

interface HomeProps {
  hasSave: boolean
  muted: boolean
  onStart: (mode: Mode) => void
  onLoad: () => void
  onSettings: (kind: 'parent' | 'audio') => void
}

export function Home({ hasSave, muted, onStart, onLoad, onSettings }: HomeProps) {
  return (
    <section className="park-screen park-home" aria-label="游戏首页">
      <div className="park-settings">
        <button type="button" className="round-btn" data-testid="audio-settings" aria-label="声音设置" onClick={() => onSettings('audio')}>
          {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>
        <button type="button" className="round-btn" data-testid="parent-settings" aria-label="家长设置" onClick={() => onSettings('parent')}>
          <Settings aria-hidden="true" />
        </button>
      </div>
      <h1 className="park-logo" aria-label="小小数学大富翁：奇妙乐园 Little Math Monopoly">
        <span className="park-letters" aria-hidden="true">
          {Array.from('小小数学大富翁', (letter, i) => <span key={i} data-letter={letter}>{letter}</span>)}
        </span>
        <span className="park-ribbon">
          <img src={itemArt.star} alt="" />奇妙乐园<img src={itemArt.star} alt="" />
        </span>
        <span className="park-english" lang="en">Little Math Monopoly</span>
      </h1>
      <div className="park-friends" aria-hidden="true">
        {(['bear', 'rabbit', 'fox', 'cat'] as const).map(character => (
          <img key={character} src={characterArt[character]} alt="" draggable={false} />
        ))}
      </div>
      <div className="park-actions">
        <button type="button" className="game-btn park-start" data-testid="start" onClick={() => onStart('solo')}>
          <Play fill="currentColor" aria-hidden="true" />开始游戏
        </button>
        <div className="park-more">
          {hasSave && (
            <button type="button" className="game-btn green" data-testid="load" onClick={onLoad}>
              <RotateCcw aria-hidden="true" />继续游戏
            </button>
          )}
          <button type="button" className="game-btn cream" data-testid="family" onClick={() => onStart('family')}>
            <UsersRound aria-hidden="true" />亲子模式
          </button>
        </div>
      </div>
    </section>
  )
}

function Back({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" className="round-btn park-back" aria-label="返回" onClick={onBack}>
      <ArrowLeft aria-hidden="true" />
    </button>
  )
}

interface CharacterProps {
  mode: Mode
  selected: Character[]
  preferred?: Character
  onPick: (character: Character) => void
  onBack: () => void
}

export function CharacterSelect({ mode, selected, preferred, onPick, onBack }: CharacterProps) {
  return (
    <section className="park-screen park-pick" aria-label="角色选择">
      <Back onBack={onBack} />
      <h1 aria-live="polite">{mode === 'family' ? '请第 ' + (selected.length + 1) + ' 位选角色' : '选一个角色'}</h1>
      <div className="park-characters">
        {CHARACTERS.map(character => {
          const chosen = selected.includes(character)
          return (
            <button type="button" key={character} className="park-choice" data-testid={'character-' + character}
              data-preferred={preferred === character} disabled={chosen} aria-pressed={chosen} onClick={() => onPick(character)}>
              <img src={characterArt[character]} alt="" draggable={false} />
              <span>{chosen && <Check aria-hidden="true" />}{characterNames[character]}{preferred === character && !chosen && <small>上次选择</small>}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

const lessons = [
  { id: 'easy', level: '初级', title: '5 以内数学启蒙', art: itemArt.apple },
  { id: 'normal', level: '中级', title: '12 以内加减法', art: itemArt.coin },
  { id: 'advanced', level: '进阶', title: '20 以内综合挑战', art: itemArt.chest },
] as const

interface DifficultyProps {
  preferred: Difficulty
  onPick: (difficulty: Difficulty) => void
  onBack: () => void
}

export function DifficultySelect({ preferred, onPick, onBack }: DifficultyProps) {
  return (
    <section className="park-screen park-pick" aria-label="难度选择">
      <Back onBack={onBack} />
      <h1>选个小挑战</h1>
      <div className="park-lessons">
        {lessons.map(({ id, level, title, art }) => (
          <button type="button" key={id} className="park-choice" data-testid={'difficulty-' + id}
            data-preferred={preferred === id} onClick={() => onPick(id)}>
            <img src={art} alt="" draggable={false} />
            <span><b>{level}</b>{title}{preferred === id && <small>当前难度</small>}</span>
            <ChevronRight aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  )
}

interface ResultProps {
  game: GameState
  onAgain: () => void
  onHome: () => void
}

function Keepsakes({ game, id }: { game: GameState; id: PlayerId }) {
  const { character, coins, stars, solved } = game.players[id]
  const shops = getShops(game, id)
  const stats = [
    { label: '金币', art: itemArt.coin, value: coins },
    { label: '星星', art: itemArt.star, value: stars },
    { label: '商店', art: shopArt[shops[0]?.shop ?? 'apple'], value: shops.length },
    { label: '答对', art: itemArt.math, value: solved },
  ]
  return (
    <article className="park-keepsakes">
      <div>
        <img src={characterArt[character]} alt="" />
        <h2>{characterNames[character]}</h2>
      </div>
      <dl>
        {stats.map(({ label, art, value }) => (
          <div key={label}>
            <dt><img src={art} alt="" />{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  )
}

export function Result({ game, onAgain, onHome }: ResultProps) {
  return (
    <section className="park-screen park-result" data-testid="result">
      <h1><img className="park-trophy" src={itemArt.trophy} alt="" />{game.config.mode === 'family' ? '我们都好棒！' : '闯关成功！'}</h1>
      <div className="park-prizes">
        <Keepsakes game={game} id={0} />
        {game.config.mode === 'family' && <Keepsakes game={game} id={1} />}
      </div>
      <div className="park-more">
        <button type="button" className="game-btn cream" data-testid="home" onClick={onHome}>
          <House aria-hidden="true" />回首页
        </button>
        <button type="button" className="game-btn" data-testid="again" onClick={onAgain}>
          <RotateCcw aria-hidden="true" />再玩一次
        </button>
      </div>
    </section>
  )
}
