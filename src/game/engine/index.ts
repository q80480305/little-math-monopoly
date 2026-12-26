export * from './gameState'
export { BOARD, getShops, type ShopId, type ShopTile, type Tile } from './boardConfig'
export { createGame, gameReducer, isAI, withoutSoloNpc } from './gameEngine'
export { isGameState } from './savedGame'
