import { Compass, Sparkles } from 'lucide-react'
import { MathChallenge } from '../MathChallenge/MathChallenge'
import { itemArt } from '../../game/assets/assetManifest'
import type { MathProblem } from '../../game/math'
import './AdventureChallenge.css'

export type AdventureScene = 'rainbow' | 'forest'

interface AdventureChallengeProps {
  scene: AdventureScene
  problem: MathProblem
  attempts: number
  voiceAvailable: boolean
  onAnswer: (answer: number) => void
  onHint: () => void
  onReplay: () => void
}

const sceneContent: Record<AdventureScene, { title: string; prompt: string; art: string }> = {
  rainbow: { title: '彩虹桥冒险', prompt: '答对题目，彩虹桥才会亮起来！', art: itemArt.star },
  forest: { title: '迷雾森林探路', prompt: '找到正确答案，穿过森林去寻宝！', art: itemArt.rest },
}

export function AdventureChallenge({ scene, problem, attempts, voiceAvailable, onAnswer, onHint, onReplay }: AdventureChallengeProps) {
  const content = sceneContent[scene]
  return (
    <section className={'adventure-challenge adventure-' + scene} aria-label={content.title} data-testid="adventure-scene">
      <div className="adventure-sky" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <header className="adventure-heading">
        <div className="adventure-badge"><Compass aria-hidden="true" /><span>冒险关卡</span></div>
        <img src={content.art} alt="" />
        <div><h2>{content.title}</h2><p>{content.prompt}</p></div>
        <Sparkles className="adventure-sparkles" aria-hidden="true" />
      </header>
      <MathChallenge problem={problem} attempts={attempts} voiceAvailable={voiceAvailable}
        onAnswer={onAnswer} onHint={onHint} onReplay={onReplay} />
    </section>
  )
}
