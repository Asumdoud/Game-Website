import { createTrafficRun, advanceTraffic } from '../../shared/traffic-rules.mjs'
import { stagedRoom } from './staged-room.js'
const engine = stagedRoom({ createRun: createTrafficRun, advanceRun: advanceTraffic, modeKey: 'trafficMode', moveType: 'traffic-move' })
export const startTraffic = engine.start
export const trafficView = engine.view
export const trafficAction = engine.action
export const trafficLeave = engine.leave
