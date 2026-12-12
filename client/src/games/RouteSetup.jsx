import { routeLengthOptions, updateRouteSettings } from './route-setup.mjs'
import './route-setup.css'

export default function RouteSetup({ startStage, routeLength, onChange, disabled = false }) {
  const settings = { startStage, routeLength }

  return <fieldset className="route-setup" disabled={disabled}>
    <legend>Route setup</legend>
    <label>Start stage<select value={startStage} onChange={(event) => onChange(updateRouteSettings(settings, { startStage: Number(event.target.value) }))}>
      {[0, 1, 2].map((stage) => <option key={stage} value={stage}>Stage {stage + 1}</option>)}
    </select></label>
    <label>Stages to play<select value={routeLength} onChange={(event) => onChange(updateRouteSettings(settings, { routeLength: Number(event.target.value) }))}>
      {routeLengthOptions(startStage).map((length) => <option key={length} value={length}>{length}</option>)}
    </select></label>
  </fieldset>
}
