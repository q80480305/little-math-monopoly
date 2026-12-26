import { expect, test, type Locator, type Page } from '@playwright/test'

const viewports = [
  { width: 390, height: 550 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 568, height: 320 },
  { width: 812, height: 375 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
]

// Check before tapping. Playwright can otherwise silently scroll a button into view.
async function checkScreen(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    await document.fonts.ready
    const issues: string[] = []
    const root = document.documentElement
    const dialog = document.querySelector('[role="dialog"]')
    for (const area of [root, dialog]) {
      if (area && (area.scrollWidth > area.clientWidth + 1 || area.scrollHeight > area.clientHeight + 1)) {
        issues.push((area === root ? 'Page' : 'Dialog') + ' overflows')
      }
    }
    for (const image of document.images) {
      if (!image.complete || !image.naturalWidth) issues.push('Missing ' + image.src)
    }
    const controls = (dialog ?? root).querySelectorAll<HTMLButtonElement>('button:enabled')
    for (const button of controls) {
      const id = button.dataset.testid ?? button.getAttribute('aria-label') ?? button.textContent
      const minSize = id === 'pause' || id === 'audio-settings' ? 44 : 64
      const box = button.getBoundingClientRect()
      if (button.offsetWidth < minSize || button.offsetHeight < minSize) issues.push(id + ' too small')
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) {
        issues.push(id + ' outside viewport')
      }
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      if (!button.contains(hit)) issues.push(id + ' covered')
    }
    return issues
  })).toEqual([])
}

async function checkBoard(page: Page, positions: [number, number]) {
  const board = page.getByTestId('board')
  await expect(board.locator('[data-tile]')).toHaveCount(24)
  await expect.poll(() => board.evaluate((element, expected) => {
    const issues: string[] = []
    const bounds = element.getBoundingClientRect()
    if (bounds.left < 0 || bounds.top < 0 || bounds.right > innerWidth || bounds.bottom > innerHeight) {
      issues.push('Board outside viewport')
    }
    const spaces = [...element.querySelectorAll<HTMLElement>('[data-tile]')]
      .sort((a, b) => Number(a.dataset.tile) - Number(b.dataset.tile))
    const tiles = spaces.map(tile => tile.getBoundingClientRect())
    const dialog = document.querySelector('[role="dialog"]')
    tiles.forEach((tile, index) => {
      if (!tile.width || !tile.height || tile.left < bounds.left || tile.top < bounds.top ||
          tile.right > bounds.right || tile.bottom > bounds.bottom) {
        issues.push('Tile outside board ' + index)
      }
      if (!dialog) {
        const hit = document.elementFromPoint(tile.x + tile.width / 2, tile.y + tile.height / 2)
        if (!spaces[index].contains(hit)) issues.push('Covered tile ' + index)
      }
      for (let other = 0; other < index; other++) {
        const previous = tiles[other]
        if (tile.left < previous.right && tile.right > previous.left &&
            tile.top < previous.bottom && tile.bottom > previous.top) {
          issues.push('Overlapping tiles ' + other + ', ' + index)
        }
      }
    })
    expected.forEach((position, player) => {
      const pawn = element.querySelector('[data-testid="pawn-' + player + '"] img')?.getBoundingClientRect()
      const tile = tiles[position]
      if (!pawn || !pawn.width || !pawn.height) {
        issues.push('Missing pawn ' + player)
        return
      }
      const x = pawn.x + pawn.width / 2
      const y = pawn.y + pawn.height / 2
      if (x < tile.left || x > tile.right || y < tile.top || y > tile.bottom) issues.push('Misplaced pawn ' + player)
    })
    return issues
  }, positions)).toEqual([])
}

test.use({ reducedMotion: 'reduce' })

for (const viewport of viewports) {
  test('play without scrolling at ' + viewport.width + '×' + viewport.height, async ({ page, hasTouch }) => {
    await page.setViewportSize(viewport)
    const failedImages: string[] = []
    page.on('response', response => {
      if (response.request().resourceType() === 'image' && response.status() >= 400) failedImages.push(response.url())
    })
    await page.addInitScript(() => {
      Math.random = () => 0
      Object.defineProperty(window, 'speechSynthesis', { value: undefined })
    })
    await page.goto('/')

    async function play(control: Locator) {
      await expect(control).toBeEnabled({ timeout: 15_000 })
      await checkScreen(page)
      if (hasTouch) await control.tap()
      else await control.click({ force: await control.getAttribute('data-testid') === 'roll' })
      await page.waitForTimeout(350)
    }

    await play(page.getByTestId('start'))
    await play(page.getByTestId('character-rabbit'))
    await play(page.getByTestId('difficulty-easy'))
    await checkBoard(page, [0, 0])
    await play(page.getByTestId('pause'))
    await play(page.getByTestId('resume'))
    await play(page.getByTestId('roll'))
    await expect(page.getByTestId('help')).toBeVisible()
    await checkBoard(page, [1, 0])
    await play(page.getByTestId('help'))
    const shopAnswer = await page.evaluate(() => JSON.parse(localStorage.getItem('little-math.game.v1')!).problem.answer as number)
    await play(page.getByRole('button', { name: '答案 ' + shopAnswer }))
    await expect(page.locator('[data-kind="help"]')).toBeVisible()
    await play(page.getByTestId('continue'))
    const purchaseAnswer = await page.evaluate(() => JSON.parse(localStorage.getItem('little-math.game.v1')!).problem.answer as number)
    await play(page.getByRole('button', { name: '答案 ' + purchaseAnswer }))
    await expect(page.locator('[data-kind="purchase"]')).toBeVisible()
    await play(page.getByTestId('continue'))
    await play(page.getByTestId('roll'))
    await expect(page.locator('[data-answer]')).toHaveCount(3)
    await checkBoard(page, [2, 1])
    const challenge = await page.evaluate(() => JSON.parse(localStorage.getItem('little-math.game.v1')!).problem as { answer: number; options: number[] })
    const wrong = challenge.options.find(option => option !== challenge.answer)!
    await play(page.getByRole('button', { name: '答案 ' + wrong }))
    await play(page.getByRole('button', { name: '答案 ' + challenge.answer }))
    await expect(page.getByTestId('continue')).toBeVisible()
    await checkScreen(page)
    expect(failedImages).toEqual([])
    expect(await page.pageErrors()).toEqual([])
  })
}
