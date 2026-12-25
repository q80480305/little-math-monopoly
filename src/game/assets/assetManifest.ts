import type { Character, ShopId } from '../engine'

const base = import.meta.env.BASE_URL + 'assets/'

function collection<T extends string>(dir: string, names: readonly T[]) {
  return Object.fromEntries(names.map(name => [name, base + dir + '/' + name + '.svg'])) as Record<T, string>
}

export const characterNames: Record<Character, string> = {
  rabbit: '小兔子', bear: '小熊', cat: '小猫', fox: '小狐狸',
}
export const characterArt = collection<Character>('characters', ['rabbit', 'bear', 'cat', 'fox'])
export const shopArt = collection<ShopId>('shops', ['apple', 'juice', 'carrot', 'honey', 'icecream', 'balloon', 'shell', 'star'])
export const itemArt = collection('items', [
  'coin', 'star', 'apple', 'balloon', 'carrot', 'chest', 'clover', 'park', 'rest',
  'flag', 'dice', 'math', 'gift', 'trophy',
] as const)
export const scenes = {
  park: base + 'scenes/park.webp',
}
