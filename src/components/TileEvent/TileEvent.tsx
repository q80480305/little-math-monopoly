import { useState } from 'react'
import { ArrowRight, Check, ChevronRight, Eye, HandHeart, ShoppingBasket, Sparkle, Volume2 } from 'lucide-react'
import { characterArt, characterNames, itemArt, shopArt } from '../../game/assets/assetManifest'
import { BOARD, isAI, type BalanceChange, type GameAction, type GameState, type Reward } from '../../game/engine'
import type { MathProblem } from '../../game/math'
import './TileEvent.css'

interface TileEventProps {
  game: GameState
  voiceAvailable: boolean
  onAction: (action: GameAction) => void
  onReplay: () => void
}

function earnings(change: BalanceChange, brief: boolean) {
  const { coinsBefore, coinsAfter, overflow } = change
  const saved = coinsAfter - coinsBefore
  const found = saved + overflow
  if (brief) {
    const coins = saved ? `${saved}枚金币` : ''
    const stars = overflow ? `${overflow}颗星星` : ''
    return `得到了${[coins, stars].filter(Boolean).join('和')}！`
  }
  if (overflow) {
    const filled = saved ? `放进${saved}枚，` : ''
    return `得到${found}枚金币！${filled}钱包里装满了${coinsAfter}枚。多出的${overflow}枚，变成了${overflow}颗星星！`
  }
  return `原来有${coinsBefore}枚金币，又得到${found}枚，现在有${coinsAfter}枚啦！`
}

export function getEventSpeech(game: GameState): string {
  const player = game.players[game.active]
  const tile = BOARD[player.position]
  if (game.phase === 'TILE_EVENT' && tile.kind === 'shop') {
    const price = `哇，买下${tile.name}要${tile.price}枚金币。你有${player.coins}枚，`
    return price + (player.coins >= tile.price
      ? '想当小老板吗？'
      : `还差${tile.price - player.coins}枚。帮忙答题，就能赚金币哦！`)
  }

  if (!game.reward) return ''
  const [change, owner] = game.reward.changes
  const ai = isAI(game)
  const who = ai ? characterNames[player.character] : '你'
  const spent = change.coinsBefore - change.coinsAfter
  const gain = spent < 0 || change.overflow ? earnings(change, ai) : ''
  switch (game.reward.kind) {
    case 'purchase':
      if (ai) return `${who}买下了${tile.name}！`
      return `你有${change.coinsBefore}枚金币，买${tile.name}花了${spent}枚，还剩${change.coinsAfter}枚。你是小老板啦！`
    case 'income': return `${who}回到自己的${tile.name}啦！${gain}`
    case 'visit': {
      const host = ai ? '你' : characterNames[game.players[owner.player].character]
      const visit = `${who}给了${host}${spent}枚参观币`
      const rest = ai ? '！' : `，还剩${change.coinsAfter}枚金币。`
      return visit + rest + (owner.overflow ? `${host}的钱包装满了，金币变成星星啦！` : '')
    }
    case 'freeVisit': return `欢迎来到${tile.name}！店主请${who}免费参观！`
    case 'start': return `${who}走完一圈啦！${gain}`
    case 'rest': return `${ai ? who : '我们'}歇一歇，补充能量！${gain}`
    case 'lucky': return `${who}找到幸运草啦！${gain}`
    case 'treasure': return `${who}打开了宝箱！${gain}`
    case 'park': return `游乐场送给${who}一颗星星！`
    case 'math':
    case 'help': return (game.problem?.success ?? `${who}答对啦！`) + gain
  }
}

function rewardScene(game: GameState, reward: Reward) {
  const player = game.players[game.active]
  const tile = BOARD[player.position]
  const shop = tile.kind === 'shop' ? shopArt[tile.shop] : itemArt.gift
  switch (reward.kind) {
    case 'purchase': return { title: '开店啦！', art: shop, label: tile.name }
    case 'income': return { title: '小店有收入！', art: shop, label: tile.name }
    case 'visit': return { title: '去做客啦！', art: shop, label: tile.name }
    case 'freeVisit': return { title: '免费参观！', art: shop, label: tile.name }
    case 'start': return { title: '走完一圈啦！', art: itemArt.flag }
    case 'rest': return { title: '休息一下', art: itemArt.rest }
    case 'lucky': return { title: '好幸运！', art: itemArt.clover }
    case 'treasure': return { title: '发现宝藏！', art: itemArt.chest }
    case 'park': return { title: '游乐场之星', art: itemArt.park }
    case 'math':
    case 'help': return { title: '答对啦！', art: itemArt.gift }
  }
}

function solution(problem: MathProblem) {
  if (problem.kind === 'compare') {
    const other = problem.answer === problem.visual.start ? problem.visual.other : problem.visual.start
    return `${problem.answer} 比 ${other} ${problem.visual.askLarger ? '多' : '少'}`
  }
  return problem.equation.replace('?', String(problem.answer))
}

// Each coin keeps its place as coins leave from the right or arrive one by one.
function Coins({ before, after }: { before: number; after: number }) {
  const capacity = Math.max(before, after)
  return (
    <div className="tile-coins" aria-hidden="true">
      {Array.from({ length: capacity }, (_, index) => {
        const order = index < before ? before - index - 1 : index - before
        const motion = index >= before ? 'in' : index >= after ? 'out' : 'stay'
        return (
          <span key={index} data-motion={motion}>
            <img src={itemArt.coin} alt="" style={{ animationDelay: `${450 + order * 300}ms` }} />
          </span>
        )
      })}
    </div>
  )
}

function StarExchange({ count }: { count: number }) {
  return (
    <span className="tile-exchange" aria-label={`${count}枚金币变成${count}颗星星`} role="img">
      <img src={itemArt.coin} alt="" />{count}
      <ArrowRight aria-hidden="true" />
      <img src={itemArt.star} alt="" />{count}
    </span>
  )
}

function Treasure({ change }: { change: BalanceChange }) {
  const count = change.coinsAfter - change.coinsBefore + change.overflow
  return (
    <div className="tile-treasure" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <img key={i} src={itemArt.coin} alt="" style={{ animationDelay: `${200 + i * 300}ms` }} />
      ))}
    </div>
  )
}

function Wallet({ game, reward }: { game: GameState; reward: Reward }) {
  const [change, owner] = reward.changes
  const { coinsBefore, coinsAfter, starsBefore, starsAfter, overflow } = change
  const delta = coinsAfter - coinsBefore
  if (reward.kind === 'freeVisit') return <p className="tile-note">店主请客啦！</p>
  if (reward.kind === 'park') {
    return (
      <div className="tile-sum">
        <img src={itemArt.star} alt="星星" />
        {starsBefore} + {starsAfter - starsBefore} = <strong>{starsAfter}</strong>
      </div>
    )
  }
  return (
    <div className="tile-wallet">
      <Coins before={coinsBefore} after={coinsAfter} />
      {delta === 0 ? <p className="tile-note">装满 {coinsAfter} 枚啦！</p> : game.problem && !overflow ? (
        <p className="tile-note">奖励 <strong>+{delta}</strong> 枚，共 <strong>{coinsAfter}</strong> 枚</p>
      ) : (
        <div className="tile-sum" aria-label="金币变化">
          {coinsBefore} {delta > 0 ? '+' : '−'} {Math.abs(delta)} = <strong>{coinsAfter}</strong>
        </div>
      )}
      {overflow > 0 && <StarExchange count={overflow} />}
      {owner && (
        <div className="tile-recipient">
          <img src={characterArt[game.players[owner.player].character]} alt="" />
          {characterNames[game.players[owner.player].character]}
          {owner.overflow ? <StarExchange count={owner.overflow} /> : (
            <span>+{owner.coinsAfter - owner.coinsBefore}<img src={itemArt.coin} alt="枚金币" /></span>
          )}
        </div>
      )}
    </div>
  )
}

export function TileEvent({ game, voiceAvailable, onAction, onReplay }: TileEventProps) {
  const [replays, setReplays] = useState(0)
  const { reward, problem, revision } = game
  const player = game.players[game.active]
  const tile = BOARD[player.position]
  const shop = game.phase === 'TILE_EVENT' && tile.kind === 'shop' ? tile : null
  const scene = shop ? { title: `买下${shop.name}？`, art: shopArt[shop.shop], label: '' }
    : reward && rewardScene(game, reward)
  if (!scene) return null
  const ai = isAI(game)
  const name = characterNames[player.character]
  const canBuy = shop && player.coins >= shop.price
  const replayLabel = voiceAvailable ? '再听一次' : '再看一次'

  function replay() {
    setReplays(value => value + 1)
    onReplay()
  }

  return (
    <section className="tile-event" data-paused={game.paused} aria-label={scene.title}>
      <header className="tile-heading">
        <img src={characterArt[player.character]} alt={name} />
        <h2>{ai && name}{scene.title}</h2>
        {!ai && (
          <button type="button" className="round-btn tile-replay" aria-label={replayLabel} onClick={replay}>
            {voiceAvailable ? <Volume2 aria-hidden="true" /> : <Eye aria-hidden="true" />}<span>{voiceAvailable ? '再听' : '再看'}</span>
          </button>
        )}
      </header>
      <div className="tile-story" key={`${game.turn}-${reward?.kind}-${replays}`} data-kind={reward?.kind}>
        <div className="tile-scene">
          <Sparkle aria-hidden="true" /><Sparkle aria-hidden="true" />
          <img src={scene.art} alt="" className="tile-hero" draggable={false} />
          {reward?.kind === 'treasure' && <Treasure change={reward.changes[0]} />}
          {shop && <div className="tile-label"><img src={itemArt.coin} alt="售价" />{shop.price} 枚</div>}
          {scene.label && <div className="tile-label">{scene.label}</div>}
          {problem && <div className="tile-label tile-solution"><Check aria-hidden="true" />{solution(problem)}</div>}
        </div>
        {shop && (
          <div className="tile-wallet">
            <Coins before={player.coins} after={player.coins} />
            <p className="tile-note">你有 <strong>{player.coins}</strong> 枚{!canBuy && <>，还差 <strong>{shop.price - player.coins}</strong> 枚</>}</p>
          </div>
        )}
        {reward && <Wallet game={game} reward={reward} />}
      </div>
      {!ai && (shop ? (
        <footer className="tile-choices">
          <button type="button" className="game-btn green" data-testid={canBuy ? 'buy' : 'help'}
            onClick={() => onAction({ type: canBuy ? 'BUY' : 'HELP', revision })}>
            {canBuy ? <><ShoppingBasket aria-hidden="true" />我要购买</> : <><HandHeart aria-hidden="true" />帮忙赚币</>}
          </button>
          <button type="button" className="game-btn cream" data-testid="skip"
            onClick={() => onAction({ type: 'SKIP', revision })}>暂时不买</button>
        </footer>
      ) : (
        <button type="button" className="game-btn tile-continue" data-testid="continue"
          onClick={() => onAction({ type: 'CONTINUE', revision })}>
          {reward?.kind === 'help' ? '回商店' : '继续'}<ChevronRight aria-hidden="true" />
        </button>
      ))}
    </section>
  )
}
