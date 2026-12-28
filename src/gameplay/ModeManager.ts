import { BoatConfig, idle, type Controls } from '../boat/BoatConfig'
import type { Simulation } from '../boat/Simulation'
import { seed, type Sea } from '../ocean/WaveField'
import { Voyage, courseCount, isCourse, trialSeed } from './Voyage'
import { Coast } from '../world/Coast'
import { BuoyContacts } from '../world/BuoyContacts'
import { worldSeed } from '../world/WorldSeed'

export const modes={free:'Free Ride',wave:'Big Wave Challenge',trial:'Time Trial'}
export type Mode=keyof typeof modes
export type Phase='Boot'|'Menu'|'Loading'|'Playing'|'Paused'|'Results'|'Recovery'
const transitions:Record<Phase,Phase[]>={
  Boot:['Menu','Recovery'], Menu:['Loading','Recovery'], Loading:['Playing','Recovery'],
  Playing:['Paused','Results','Loading','Recovery'], Paused:['Playing','Loading','Menu','Recovery'],
  Results:['Loading','Menu','Recovery'], Recovery:[],
}
export const startTicks=3*BoatConfig.hz
export type Change=[number,number,number,Sea]
function bits(c:Controls) {
  return Number(c.gas)+2*Number(c.brake)+4*Number(c.boost)+8*Number(c.brace)
}
export function readChange(input:Controls,[,mask,steer]:Change) {
  input.gas=!!(mask&1)
  input.brake=!!(mask&2)
  input.boost=!!(mask&4)
  input.brace=!!(mask&8)
  input.steer=steer
}

// Only this class advances a run. A control change at tick N applies to
// the interval [N, N+1). Pauses and the starting lights consume no boat ticks.
export class ModeManager {
  phase:Phase='Boot'
  countdown=0
  readonly trip=new Voyage()
  readonly coast:Coast
  readonly buoys:BuoyContacts
  private changes:Change[]=[]
  private initial:Sea='big'
  private freeSea:Sea
  nextCourse=0
  constructor(readonly sim:Simulation) {
    this.coast=new Coast(sim.world,sim.origin)
    this.buoys=new BuoyContacts(sim)
    this.freeSea=sim.frame.field.sea
    this.trip.reset(sim.state,sim.frame,'free')
  }
  private move(next:Phase) {
    if(!transitions[this.phase].includes(next)) throw Error(this.phase+' → '+next)
    this.phase=next
  }
  menu() {
    this.move('Menu')
    this.sim.frame.field.transition('big')
    this.coast.chunks.dispose()
    this.buoys.clear()
    this.sim.reset()
    this.trip.reset(this.sim.state,this.sim.frame,'free')
    this.countdown=0
    this.changes=[]
  }
  start(mode:Mode,courseSeed=mode==='trial'?trialSeed+this.nextCourse:trialSeed) {
    if(!isCourse(courseSeed)) throw Error('Unknown course')
    this.move('Loading')
    this.initial=mode==='wave'?'big':mode==='trial'?'calm':this.freeSea
    this.sim.frame.field.transition(this.initial)
    this.coast.chunks.dispose()
    this.buoys.clear()
    this.sim.reset()
    this.trip.reset(this.sim.state,this.sim.frame,mode,courseSeed)
    if(mode==='trial') this.nextCourse=(courseSeed-trialSeed+1)%courseCount
    this.countdown=mode==='free'?0:startTicks
    this.changes=[]
  }
  ready() { this.move('Playing') }
  pause(paused:boolean) {
    if(paused && this.phase==='Playing') this.move('Paused')
    if(!paused && this.phase==='Paused') this.move('Playing')
  }
  lost() { if(this.phase!=='Recovery') this.move('Recovery') }

  step(input:Controls) {
    if(this.phase!=='Playing') return false
    if(this.countdown) { this.countdown--; return false }
    const {frame,state}=this.sim
    const mask=bits(input),last=this.changes.at(-1),sea=frame.field.sea
    if(!last || mask!==last[1] || input.steer!==last[2] || last[3]!==sea)
      this.changes.push([state.tick,mask,input.steer,sea])
    if(this.trip.mode==='free') {
      this.freeSea=sea
      this.buoys.prepare()
    }
    this.coast.chunks.update(state.position.x,state.position.z)
    this.sim.step(input)
    if(this.trip.mode==='free') this.buoys.resolve()
    const cue=this.trip.step(state)
    if(this.trip.finished) this.move('Results')
    return cue
  }

  trace() {
    const {state:s}=this.sim
    return {
      version:1,hz:BoatConfig.hz,seed,worldSeed,courseSeed:this.trip.courseSeed,sea:this.initial,mode:this.trip.mode,
      ticks:s.tick,inputs:this.changes.slice(),events:this.trip.events.slice(),
      result:{outcome:this.trip.outcome,score:this.trip.score,position:s.position.toArray(),
        rotation:s.rotation.toArray(),health:s.health,energy:this.trip.energy,distance:this.trip.distance},
    }
  }
}

export type Trace=ReturnType<ModeManager['trace']>

// Test driver for exported runs. Skip wall time in pauses and re-run the
// actual physics, gate tests and scoring, never recorded poses or events.
export function replay(sim:Simulation,data:Trace) {
  if(data.version!==1 || data.hz!==BoatConfig.hz || data.seed!==seed ||
    (data.worldSeed!==undefined && data.worldSeed!==worldSeed) || !isCourse(data.courseSeed))
    throw Error('Incompatible BLUEWATER trace')
  sim.frame.field.transition(data.sea)
  const game=new ModeManager(sim)
  game.menu()
  game.start(data.mode,data.courseSeed)
  game.ready()
  const command={...idle}
  while(game.countdown) game.step(command)
  let i=0
  for(let tick=0;tick<data.ticks;tick++) {
    const change=data.inputs[i]
    if(change && change[0]===tick) {
      readChange(command,change)
      sim.frame.field.transition(change[3])
      i++
    }
    game.step(command)
  }
  return game.trace()
}
