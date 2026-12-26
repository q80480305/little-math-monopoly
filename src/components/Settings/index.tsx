import { useState } from 'react'
import { AudioLines, BellRing, Check, Flag, Headphones, LockKeyhole, Music2, Play, Settings as Gear, Shapes, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { audio } from '../../game/audio'
import { defaultPreferences, type Preferences } from './preferences'
import './Settings.css'

export { clearPreferences, defaultPreferences, loadPreferences, savePreferences, type Preferences } from './preferences'

interface SettingsProps {
  kind: 'parent' | 'audio'
  prefs: Preferences
  hasVoice: boolean
  onChange: (prefs: Preferences) => void
  onClose: () => void
  onReset: () => void
}

const levels = [
  ['easy', '初级', '5 以内'],
  ['normal', '中级', '10 以内'],
  ['advanced', '进阶', '10 以内综合'],
] as const

const channels = [
  ['voice', '语音', AudioLines],
  ['music', '音乐', Music2],
  ['effects', '音效', BellRing],
] as const

function AudioControls({ kind, prefs, hasVoice, onChange }: Pick<SettingsProps, 'kind' | 'prefs' | 'hasVoice' | 'onChange'>) {
  const audibleVolume = prefs.volume || prefs.volumeBeforeMute || defaultPreferences.volume
  const muted = !prefs.volume || (!prefs.voice && !prefs.effects && !prefs.music)
  const percent = Math.round(prefs.volume * 100) + '%'

  function changeVolume(volume: number) {
    onChange({ ...prefs, volume, volumeBeforeMute: volume === 0 ? audibleVolume : undefined })
  }

  function toggleMute() {
    if (!muted) return changeVolume(0)
    const channelsOff = !prefs.voice && !prefs.effects && !prefs.music
    onChange({
      ...prefs,
      volume: audibleVolume,
      volumeBeforeMute: undefined,
      voice: channelsOff || prefs.voice,
      effects: channelsOff || prefs.effects,
    })
  }

  function playSample() {
    audio.unlock()
    if (prefs.effects) audio.play('tap')
    if (prefs.voice && audio.hasVoice()) void audio.speak('一、二、三，一起出发吧！')
  }

  return (
    <div className="settings-audio">
      <div className="settings-channels">
        {channels.map(([channel, label, Icon]) => (
          <button key={channel} type="button" role="switch" aria-checked={prefs[channel]}
            data-testid={'settings-' + channel} onClick={() => onChange({ ...prefs, [channel]: !prefs[channel] })}>
            <Icon aria-hidden="true" />{label}
            <span className="settings-track" aria-hidden="true">{prefs[channel] && <Check size={15} />}</span>
          </button>
        ))}
      </div>
      <div className="settings-volume">
        <button type="button" className="round-btn" data-testid="settings-mute"
          aria-label={muted ? '打开声音' : '静音'} onClick={toggleMute}>
          {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>
        <input type="range" min="0" max="1" step="0.01" aria-label="音量" aria-valuetext={percent}
          data-testid="settings-volume" value={prefs.volume} onChange={e => changeVolume(e.currentTarget.valueAsNumber)}
          style={{ backgroundImage: 'linear-gradient(to right, #f6a22b ' + percent + ', #ead4b3 ' + percent + ')' }} />
        <span>{percent}</span>
      </div>
      {prefs.voice && !hasVoice && <p role="status">设备暂时没有普通话语音，可看图玩游戏。</p>}
      {kind === 'audio' && (
        <button type="button" className="game-btn" data-testid="settings-sample"
          disabled={muted || (!prefs.effects && !prefs.music && !hasVoice)} onClick={playSample}>
          <Play fill="currentColor" aria-hidden="true" />试听一下
        </button>
      )}
    </div>
  )
}

function ResetConfirmation({ onReset, onCancel }: { onReset: () => void; onCancel: () => void }) {
  const [answer, setAnswer] = useState<number>()
  return (
    <div className="settings-confirm">
      <LockKeyhole size={42} aria-hidden="true" />
      <h3>重置游戏数据？</h3>
      <p>将清除游戏进度，恢复默认设置。</p>
      <strong>请家长选择答案　7 × 8 = ?</strong>
      <div className="settings-options" role="group" aria-label="家长验证">
        {[48, 56, 64].map(value => (
          <button type="button" key={value} data-testid={'settings-answer-' + value}
            aria-pressed={answer === value} onClick={() => setAnswer(value)}>{value}</button>
        ))}
      </div>
      {answer && answer !== 56 && <p role="status">请家长再算一次。</p>}
      <div className="settings-actions">
        <button type="button" className="game-btn cream" data-testid="settings-reset-cancel" onClick={onCancel}>取消</button>
        <button type="button" className="game-btn" disabled={answer !== 56}
          data-testid="settings-reset-confirm" onClick={onReset}>确认重置</button>
      </div>
    </div>
  )
}

export function Settings({ kind, prefs, hasVoice, onChange, onClose, onReset }: SettingsProps) {
  const [confirming, setConfirming] = useState(false)
  const parent = kind === 'parent'
  const Icon = parent ? Gear : Headphones
  return (
    <div className="settings-panel">
      <header className="settings-header">
        <Icon size={34} aria-hidden="true" />
        <h2>{parent ? '家长设置' : '声音设置'}</h2>
        <button type="button" className="round-btn" data-testid="settings-close" aria-label="关闭设置" onClick={onClose}>
          <X aria-hidden="true" />
        </button>
      </header>
      {parent && confirming ? <ResetConfirmation onCancel={() => setConfirming(false)} onReset={onReset} /> : (
        <>
          {parent && (
            <>
              <div>
                <h3><Shapes aria-hidden="true" />数学难度<small>难度和圈数下局生效</small></h3>
                <div className="settings-options" role="group" aria-label="数学难度">
                  {levels.map(([difficulty, name, range]) => (
                    <button type="button" key={difficulty} data-testid={'settings-difficulty-' + difficulty}
                      aria-pressed={prefs.difficulty === difficulty} onClick={() => onChange({ ...prefs, difficulty })}>
                      {name}<small>{range}</small>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <h3><Flag aria-hidden="true" />游戏圈数</h3>
                <div className="settings-options" role="group" aria-label="游戏圈数">
                  {([1, 2, 3] as const).map(laps => (
                    <button type="button" key={laps} data-testid={'settings-laps-' + laps}
                      aria-pressed={prefs.laps === laps} onClick={() => onChange({ ...prefs, laps })}>{laps} 圈</button>
                  ))}
                </div>
              </div>
            </>
          )}
          <AudioControls kind={kind} prefs={prefs} hasVoice={hasVoice} onChange={onChange} />
          {parent && (
            <button type="button" className="settings-reset" data-testid="settings-reset" onClick={() => setConfirming(true)}>
              <Trash2 size={18} aria-hidden="true" />重置游戏数据
            </button>
          )}
        </>
      )}
    </div>
  )
}
