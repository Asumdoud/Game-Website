import { createAirRun, advanceAir } from '../../shared/air-rules.mjs'
import { stagedRoom } from './staged-room.js'
const engine = stagedRoom({ createRun: createAirRun, advanceRun: advanceAir, modeKey: 'airMode', moveType: 'air-move', createRunOptions: (room) => room.routeOptions })
export const startAir = engine.start
export const airView = engine.view
export const airAction = engine.action
export const airLeave = engine.leave
