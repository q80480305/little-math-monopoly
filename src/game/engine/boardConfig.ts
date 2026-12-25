import type { GameState, PlayerId } from './gameState'

const streets = ['水果街', '动物街', '游乐街', '宝藏街'] as const

export type ShopId = 'apple' | 'juice' | 'carrot' | 'honey' | 'icecream' | 'balloon' | 'shell' | 'star'

type Destination = { name: string } & (
  | { kind: 'shop'; shop: ShopId; price: 2 | 3 }
  | { kind: 'start' | 'math' | 'lucky' | 'treasure' | 'park' | 'rest'; shop?: never; price?: never }
)

export type Tile = Destination & {
  index: number
  col: number
  row: number
  street: typeof streets[number]
}

export type ShopTile = Extract<Tile, { kind: 'shop' }>

const route: readonly Destination[] = [
  { kind: 'start', name: '起点' },
  { kind: 'shop', name: '苹果屋', shop: 'apple', price: 2 },
  { kind: 'math', name: '数学挑战' },
  { kind: 'lucky', name: '幸运格' },
  { kind: 'shop', name: '果汁店', shop: 'juice', price: 3 },
  { kind: 'math', name: '数学挑战' },

  { kind: 'treasure', name: '宝箱' },
  { kind: 'shop', name: '胡萝卜屋', shop: 'carrot', price: 2 },
  { kind: 'math', name: '数学挑战' },
  { kind: 'lucky', name: '幸运格' },
  { kind: 'shop', name: '蜂蜜屋', shop: 'honey', price: 3 },
  { kind: 'math', name: '数学挑战' },

  { kind: 'treasure', name: '宝箱' },
  { kind: 'shop', name: '冰淇淋店', shop: 'icecream', price: 3 },
  { kind: 'math', name: '数学挑战' },
  { kind: 'park', name: '游乐场' },
  { kind: 'shop', name: '气球店', shop: 'balloon', price: 2 },
  { kind: 'rest', name: '休息站' },

  { kind: 'lucky', name: '幸运格' },
  { kind: 'shop', name: '贝壳屋', shop: 'shell', price: 2 },
  { kind: 'math', name: '数学挑战' },
  { kind: 'park', name: '游乐场' },
  { kind: 'shop', name: '星星屋', shop: 'star', price: 3 },
  { kind: 'rest', name: '休息站' },
]

// Each street includes its starting corner. The next street owns the far corner.
const side = route.length / streets.length
export const BOARD: readonly Tile[] = route.map((destination, index) => {
  const street = Math.floor(index / side)
  const offset = index % side
  return {
    ...destination,
    index,
    street: streets[street],
    col: [0, offset, side, side - offset][street],
    row: [side - offset, 0, offset, side][street],
  }
})

export function getShops(state: GameState, playerId: PlayerId): ShopTile[] {
  return BOARD.filter((tile): tile is ShopTile => tile.kind === 'shop' && state.owners[tile.index] === playerId)
}
