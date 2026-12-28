import type { ModeManager } from './ModeManager'
import type { BoatState } from '../boat/BoatState'
import type { Voyage } from './Voyage'
import { el } from './Instruments'

export function hazardous(s:BoatState,trip:Voyage) {
  return s.airborne||s.capsized||s.lip>.06||s.wash>.12||s.impact>2||trip.onCrest||trip.onFace
}

const navigation={
  free:'N cycles destinations. Steer toward the gold arrow.',
  trial:'Pass between the numbered buoys. Teal marks the next gate.',
  wave:'Follow the shoulder arrow. Carve across the face to build momentum.',
}
export function lesson(game:ModeManager) {
  const t=game.sim.state.seconds
  if(game.phase!=='Playing'||game.countdown||t>=30) return ''
  if(t<6) return game.trip.mode==='free'?'Hold W to accelerate. Steer with A and D.':
    game.trip.mode==='wave'?'Hold W and follow the shoulder arrow. Steer with A and D.':
    'Hold W. Steer between the orange buoys with A and D.'
  if(t<12) return navigation[game.trip.mode]
  if(t<18) return 'Hold S to brake, then reverse. Space braces for landing.'
  if(t<24) return 'Hold Shift with throttle for extra trim. C changes camera.'
  return 'Esc pauses the ride. R restarts from open water.'
}

export class Tutorial {
  private readonly panel=el('tips')
  private readonly line=el('instruction')
  private safeAt=0
  private elapsed=false
  constructor(private readonly game:ModeManager,private readonly finish:()=>void) {
    el('skip').onclick=()=>this.skip()
  }
  skip() {
    if(this.panel.hidden) return
    this.panel.hidden=true
    this.finish()
    document.querySelector('canvas')!.focus()
  }
  reset() {this.safeAt=0;this.elapsed=false;this.panel.hidden=true}
  draw(enabled:boolean) {
    const {game}=this,s=game.sim.state
    if(hazardous(s,game.trip)) this.safeAt=s.seconds+1
    const text=enabled?lesson(game):''
    if(!this.elapsed && s.seconds>=30) {
      this.elapsed=true
      if(enabled) this.finish()
    }
    const hidden=!text || s.seconds<this.safeAt || !el('notice').hidden
    if(hidden && this.panel.contains(document.activeElement) && game.phase==='Playing') {
      document.querySelector('canvas')!.focus()
    }
    if(this.panel.hidden!==hidden) this.panel.hidden=hidden
    if(!this.panel.hidden && this.line.textContent!==text) this.line.textContent=text
  }
}
