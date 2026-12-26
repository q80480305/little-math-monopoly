import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Flag, Pause, Volume2, VolumeX } from 'lucide-react'
import type { CSSProperties } from 'react'
import { characterArt, characterNames, itemArt, scenes, shopArt } from '../game/assets/assetManifest'
import { BOARD, isAI, type GameState, type PlayerId, type Tile } from '../game/engine'
import './GameBoard.css'

const tileArt = {
  start: itemArt.flag, math: itemArt.math, lucky: itemArt.clover,
  treasure: itemArt.chest, park: itemArt.park, rest: itemArt.rest,
}
const directions = [ChevronUp, ChevronRight, ChevronDown, ChevronLeft]
const pips: readonly number[][] = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]]

function coords(tile: Tile): CSSProperties {
  return { '--col': tile.col, '--row': tile.row } as CSSProperties
}

function Pawn({ game, id }: { game: GameState; id: PlayerId }) {
  const { character, position } = game.players[id]
  const shared = game.config.mode === 'family' && game.players[1 - id].position === position
  return <div className="board-pawn" style={coords(BOARD[position])} data-testid={'pawn-' + id}
    data-position={position} data-player={id} data-shared={shared} data-active={game.active === id}
    aria-label={characterNames[character] + '在' + BOARD[position].name}>
    <div className="pawn-figure" key={position} data-hop={game.phase === 'MOVING' && game.active === id}>
      <span className="pawn-base" />
      <img src={characterArt[character]} alt="" draggable={false} />
    </div>
  </div>
}

function PlayerCard({ game, id }: { game: GameState; id: PlayerId }) {
  const { character, coins, stars } = game.players[id]
  return <section className="player-card" data-player={id} data-testid={'player-card-' + id} data-active={game.active === id}
    aria-label={characterNames[character] + (game.active === id ? '，当前回合' : '')}>
    <img className="player-face" src={characterArt[character]} alt="" />
    <div className="player-details">
      <strong>{characterNames[character]}</strong>
      <div className="player-totals">
        <span key={'coins' + coins}><img src={itemArt.coin} alt="金币" />{coins}</span>
        <span key={'stars' + stars}><img src={itemArt.star} alt="星星" />{stars}</span>
      </div>
    </div>
  </section>
}

function turnText(game: GameState) {
  const name = characterNames[game.players[game.active].character]
  switch (game.phase) {
    case 'ROLLING_DICE': return name + '在摇骰子'
    case 'MOVING': return '走 ' + game.steps + ' / ' + game.roll + ' 步'
    case 'AI_TURN':
    case 'READY': return '轮到' + name + '啦！'
    case 'MATH_CHALLENGE': return '一起数一数'
    default: return BOARD[game.players[game.active].position].name
  }
}

interface BoardProps {
  game: GameState
  muted: boolean
  onPause: () => void
  onAudio: () => void
  onRoll: () => void
}

export function GameBoard({ game, muted, onPause, onAudio, onRoll }: BoardProps) {
  const rollable = game.phase === 'READY' && !game.paused
  const rolling = game.phase === 'ROLLING_DICE'
  const playerPosition = game.players[game.active].position
  const lapProgress = game.config.mode === 'family'
    ? Math.max(...game.players.map(player => player.laps))
    : game.players[0].laps
  return <section className="game-room" data-paused={game.paused} aria-label="奇妙乐园棋盘">
    <div className="game-hud">
      <PlayerCard game={game} id={0} />
      {game.config.mode === 'family' && <PlayerCard game={game} id={1} />}
      <div className="game-controls">
        <button type="button" className="round-btn" onClick={onAudio} aria-label="声音设置" data-testid="audio-settings">
          {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>
        <button type="button" className="round-btn" onClick={onPause} aria-label="暂停" data-testid="pause">
          <Pause fill="currentColor" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div className="board" data-testid="board">
      <div className="board-park" style={{ backgroundImage: 'url(' + scenes.park + ')' }} />
      {BOARD.map((tile, index) => {
        const owner = game.owners[index]
        const Direction = directions[Math.floor(index / 6)]
        return <div className="board-tile" key={index} style={coords(tile)} data-tile={index} data-tile-kind={tile.kind}
          data-highlight={playerPosition === index} data-owner={owner} title={tile.street + ' · ' + tile.name}>
          <Direction className="tile-arrow" aria-hidden="true" />
          <img className="tile-art" src={tile.kind === 'shop' ? shopArt[tile.shop] : tileArt[tile.kind]} alt="" />
          <span>{tile.name}</span>
          {owner !== undefined && <span className="tile-owned" aria-label={characterNames[game.players[owner].character] + '的小店'}>
            <Flag aria-hidden="true" fill="currentColor" />
          </span>}
        </div>
      })}
      <span className="street street-fruit">水果街</span><span className="street street-animal">动物街</span>
      <span className="street street-fun">游乐街</span><span className="street street-treasure">宝藏街</span>
      <Pawn game={game} id={0} />
      {game.config.mode === 'family' && <Pawn game={game} id={1} />}
      <div className="board-dock">
        <span className="lap-counter" aria-label="圈数进度"><img src={itemArt.flag} alt="" />
          {Math.min(lapProgress, game.config.laps)} / {game.config.laps} 圈</span>
        <span className="turn-text" role="status">{turnText(game)}</span>
        <button className="game-btn board-roll" data-testid="roll" type="button" onClick={onRoll}
          disabled={!rollable} aria-label="掷骰子" data-rolling={rolling}>
          {game.roll > 0 && !rolling ? <span className="shown-die" aria-label={game.roll + ' 点'}>
            {pips[game.roll].map(pip => <i key={pip} style={{ gridArea: Math.ceil(pip / 3) + ' / ' + ((pip - 1) % 3 + 1) }} />)}
          </span> : <img src={itemArt.dice} alt="" draggable={false} />}
          {isAI(game) ? '伙伴的回合' : game.roll > 0 && !rolling ? game.roll + ' 点' : '掷骰子'}
        </button>
      </div>
    </div>
  </section>
}
