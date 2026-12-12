import { createTrafficRun, advanceTraffic, trafficBoardSizes } from '../../shared/traffic-rules.mjs'
import { stagedRoom } from './staged-room.js'
const engine = stagedRoom({
  createRun: createTrafficRun,
  advanceRun: advanceTraffic,
  modeKey: 'trafficMode',
  moveType: 'traffic-move',
  createRunOptions: (room) => ({
    ...room.routeOptions,
    boardSize: trafficBoardSizes.includes(room.trafficBoardSize) ? room.trafficBoardSize : 6,
  }),
})
export const startTraffic = engine.start
export const trafficView = engine.view
export const trafficAction = engine.action
export const trafficLeave = engine.leave
