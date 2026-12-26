export * from './gameState'
export { BOARD, getShops, type ShopId, type ShopTile, type Tile } from './boardConfig'
export { createGame, gameReducer, isAI, toSoloGame } from './gameEngine'
export { isGameState } from './savedGame'
