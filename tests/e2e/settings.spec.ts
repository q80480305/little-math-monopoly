import { expect, test, type Page } from '@playwright/test'
import type { Preferences } from '../../src/components/Settings'
import type { GameState } from '../../src/game/engine'

test.use({ reducedMotion: 'reduce' })

function saved(page: Page): Promise<{ game: GameState | null; preferences: Preferences | null }> {
  return page.evaluate(() => ({
    game: JSON.parse(localStorage.getItem('little-math.game.v1') ?? 'null'),
    preferences: JSON.parse(localStorage.getItem('little-math.preferences.v1') ?? 'null'),
  }))
}

async function start(page: Page) {
  await page.getByTestId('start').click()
  await page.getByTestId('character-fox').click()
  await page.getByTestId('difficulty-normal').click()
  await expect(page.getByTestId('roll')).toBeEnabled()
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('parent choices survive refresh and only a verified reset clears the game', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('parent-settings').click()
  await page.getByTestId('settings-difficulty-normal').click()
  await page.getByTestId('settings-laps-2').click()
  await page.getByTestId('settings-voice').click()
  await expect(page.getByTestId('settings-music')).toBeChecked()
  await page.getByTestId('settings-music').click()
  await page.getByTestId('settings-volume').fill('0.35')
  await page.getByTestId('settings-close').click()
  await page.reload()

  await page.getByTestId('parent-settings').click()
  await expect(page.getByTestId('settings-difficulty-normal')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('settings-laps-2')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('settings-voice')).not.toBeChecked()
  await expect(page.getByTestId('settings-music')).not.toBeChecked()
  await expect(page.getByTestId('settings-volume')).toHaveValue('0.35')
  await page.getByTestId('settings-close').click()
  await start(page)
  await page.getByTestId('pause').click()
  await page.getByTestId('home').click()
  await expect(page.getByTestId('load')).toBeVisible()
  const before = await saved(page)
  expect(before.game?.config).toMatchObject({ difficulty: 'normal', laps: 2 })
  expect(before.preferences).toMatchObject({ character: 'fox', voice: false, volume: 0.35 })

  await page.getByTestId('parent-settings').click()
  await page.getByTestId('settings-reset').click()
  const confirm = page.getByTestId('settings-reset-confirm')
  await expect(confirm).toBeDisabled()
  await page.getByTestId('settings-answer-48').click()
  await expect(confirm).toBeDisabled()
  await page.getByTestId('settings-answer-56').click()
  await expect(confirm).toBeEnabled()
  await page.getByTestId('settings-reset-cancel').click()
  expect(await saved(page)).toEqual(before)

  await page.getByTestId('settings-reset').click()
  await expect(confirm).toBeDisabled()
  await page.getByTestId('settings-answer-56').click()
  await confirm.click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(await saved(page)).toEqual({ game: null, preferences: null })
  await page.reload()
  await expect(page.getByTestId('start')).toBeVisible()
  await expect(page.getByTestId('load')).toBeHidden()
  await page.getByTestId('parent-settings').click()
  await expect(page.getByTestId('settings-difficulty-easy')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('settings-laps-1')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('settings-voice')).toBeChecked()
  await expect(page.getByTestId('settings-music')).toBeChecked()
  await expect(page.getByTestId('settings-volume')).toHaveValue('0.8')
})

test('mute, preview and in-game replay use the selected Mandarin voice and volume', async ({ page }) => {
  // Capture requests at the browser speech boundary, independent of installed OS voices.
  type Phrase = Pick<SpeechSynthesisUtterance, 'text' | 'lang' | 'volume'>
  await page.addInitScript(() => {
    Math.random = () => 0 // The first normal roll reaches a math challenge.
    const phrases: Phrase[] = []
    Object.defineProperties(window, {
      SpeechSynthesisUtterance: { value: class { constructor(readonly text: string) {} } },
      speechSynthesis: { value: {
        phrases,
        getVoices: () => [{ name: '普通话', lang: 'zh-CN', localService: true }],
        speak(utterance: SpeechSynthesisUtterance) {
          const { text, lang, volume } = utterance
          phrases.push({ text, lang, volume })
          utterance.onend?.(new Event('end') as SpeechSynthesisEvent)
        },
        cancel() {},
      } },
    })
  })
  const phrases = () => page.evaluate(() => (window.speechSynthesis as SpeechSynthesis & { phrases: Phrase[] }).phrases)
  await page.goto('/')
  expect(await phrases()).toEqual([])
  await page.getByTestId('audio-settings').click()
  await page.getByTestId('settings-effects').click()
  await page.getByTestId('settings-volume').fill('0.4')
  const mute = page.getByTestId('settings-mute')
  const sample = page.getByTestId('settings-sample')
  await mute.click()
  await expect(page.getByTestId('settings-volume')).toHaveValue('0')
  await expect(sample).toBeDisabled()
  await page.getByTestId('settings-close').click()
  await expect(page.getByTestId('audio-settings').locator('.lucide-volume-x')).toBeVisible()
  await page.getByTestId('audio-settings').click()
  await expect(sample).toBeDisabled()
  await mute.click()
  await expect(page.getByTestId('settings-volume')).toHaveValue('0.4')
  await sample.click()
  expect((await phrases()).at(-1)).toMatchObject({ lang: 'zh-CN', volume: 0.4 })
  await page.getByTestId('settings-close').click()
  await start(page)
  await page.getByTestId('roll').click()
  const replay = page.getByRole('button', { name: '再听一次' })
  await expect(replay).toBeVisible()
  await expect.poll(async () => (await saved(page)).game?.phase).toBe('MATH_CHALLENGE')
  const original = (await saved(page)).game
  const question = { text: original?.problem?.speech, lang: 'zh-CN', volume: 0.4 }
  await expect.poll(async () => (await phrases()).at(-1)).toEqual(question)
  expect((await phrases()).slice(-3, -1).map(phrase => phrase.text)).toEqual(['一', '二'])
  await page.getByRole('button', { name: '看演示' }).click()
  expect((await phrases()).at(-1)?.text).toEqual(original?.problem?.hint)

  await page.getByTestId('audio-settings').click()
  await expect.poll(async () => (await saved(page)).game?.paused).toBe(true)
  await page.getByTestId('settings-voice').click()
  await page.getByTestId('settings-music').click()
  await expect(sample).toBeDisabled()
  const silent = await phrases()
  await page.getByTestId('settings-close').click()
  const watch = page.getByRole('button', { name: '再看一次' })
  await watch.click()
  expect(await phrases()).toEqual(silent)
  await page.reload()
  await page.getByTestId('resume').click()
  await watch.click()
  expect(await phrases()).toEqual([])
  await page.getByTestId('audio-settings').click()
  await expect(page.getByTestId('settings-voice')).not.toBeChecked()
  await expect(page.getByTestId('settings-effects')).not.toBeChecked()
  await page.getByTestId('settings-voice').click()
  await page.getByTestId('settings-close').click()
  await expect(replay).toBeVisible()
  await expect.poll(async () => (await phrases()).at(-1)).toEqual(question)
  const resumed = await phrases()
  await replay.click()
  expect(await phrases()).toEqual([...resumed, question])
  expect((await saved(page)).game).toMatchObject({ paused: false, problem: original?.problem, players: original?.players })
})

test('music can play on its own and remains independent when unmuted', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('audio-settings').click()
  await page.getByTestId('settings-voice').click()
  await page.getByTestId('settings-effects').click()
  await expect(page.getByTestId('settings-music')).toBeChecked()
  await expect(page.getByTestId('settings-sample')).toBeEnabled()

  const mute = page.getByTestId('settings-mute')
  await mute.click()
  await expect(page.getByTestId('settings-volume')).toHaveValue('0')
  await mute.click()
  await expect(page.getByTestId('settings-volume')).toHaveValue('0.8')
  await expect(page.getByTestId('settings-voice')).not.toBeChecked()
  await expect(page.getByTestId('settings-effects')).not.toBeChecked()
  await expect(page.getByTestId('settings-music')).toBeChecked()
})

test('a blocked speech service still allows sound effects and a playable board', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      get() { throw new DOMException('Speech unavailable', 'NotAllowedError') },
    })
  })
  await page.goto('/')
  await page.getByTestId('audio-settings').click()
  await expect(page.getByRole('status')).toContainText('普通话')
  await page.getByTestId('settings-sample').click()
  await page.getByTestId('settings-effects').click()
  await page.getByTestId('settings-music').click()
  await expect(page.getByTestId('settings-sample')).toBeDisabled()
  await page.getByTestId('settings-volume').fill('0.35')
  await page.getByTestId('settings-mute').click()
  await page.getByTestId('settings-close').click()
  await page.reload()
  await page.getByTestId('audio-settings').click()
  await expect(page.getByTestId('settings-volume')).toHaveValue('0')
  await page.getByTestId('settings-mute').click()
  await expect(page.getByTestId('settings-volume')).toHaveValue('0.35')
  await expect(page.getByTestId('settings-effects')).not.toBeChecked()
  await expect(page.getByTestId('settings-music')).not.toBeChecked()
  await page.getByTestId('settings-close').click()
  await start(page)
  await page.getByTestId('roll').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('button', { name: '再看一次' })).toBeVisible()
})

test('only a played game gives a previous character, while the course follows parent settings', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('parent-settings').click()
  await page.getByTestId('settings-difficulty-advanced').click()
  await page.getByTestId('settings-close').click()
  await page.getByTestId('start').click()
  await expect(page.getByText('上次选择')).toHaveCount(0)
  await page.getByTestId('character-fox').click()
  await expect(page.getByTestId('difficulty-advanced')).toContainText('当前难度')
  await page.getByTestId('difficulty-normal').click()
  await page.getByTestId('pause').click()
  await page.getByTestId('home').click()
  await page.getByTestId('start').click()
  await expect(page.getByTestId('character-fox')).toContainText('上次选择')
  await page.getByTestId('character-cat').click()
  await expect(page.getByTestId('difficulty-normal')).toContainText('当前难度')
})
