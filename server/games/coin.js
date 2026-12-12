import { createCoinRun, advanceCoin, tickCoin } from '../../shared/coin-rules.mjs'
import { stagedRoom } from './staged-room.js'
const engine = stagedRoom({ createRun: createCoinRun, advanceRun: advanceCoin, modeKey: 'coinMode', moveType: 'coin-move', tickRun: tickCoin, createRunOptions: (room) => room.routeOptions })
export const startCoin = engine.start
export const coinView = engine.view
export const coinAction = engine.action
export const coinLeave = engine.leave
export const coinTick = engine.tick
