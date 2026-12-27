import type { BoatState } from '../boat/BoatState'
import { period, type BreakerFrame } from '../ocean/BreakingWave'
import { challengeSeconds, trialSeconds, type Voyage } from './Voyage'
import { modes } from './ModeManager'
import { viewNames, type CameraRig } from './CameraRig'

export const el=(id:string)=>document.getElementById(id)!
const set=(id:string,text:string)=>{ if(el(id).textContent!==text) el(id).textContent=text }
const seas={calm:'Calm',swell:'Swell',big:'Big Wave'}
const points=['N','NE','E','SE','S','SW','W','NW']
export const knots=(v:number)=>Math.round(v*1.94384)
export const metres=(m:number)=>m<1000?Math.floor(m)+' m':(m/1000).toFixed(2)+' km'
export const duration=(s:number)=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0')

export class FrameWindow {
  private readonly frames=new Float32Array(180)
  private readonly buffer=new Float32Array(180)
  private count=0
  private head=0
  private sum=0
  reset() { this.count=this.head=this.sum=0 }
  push(ms:number) {
    if(ms<=0) return
    if(this.count===this.frames.length) this.sum-=this.frames[this.head]!
    else this.count++
    this.frames[this.head]=ms
    this.sum+=this.frames[this.head]!
    this.head=(this.head+1)%this.frames.length
  }
  get fps() { return this.sum?1000*this.count/this.sum:0 }
  get p95() {
    if(!this.count) return 0
    this.buffer.set(this.frames)
    this.buffer.fill(Infinity,this.count)
    this.buffer.sort()
    return this.buffer[Math.ceil(this.count*.95)-1]!
  }
}

export class Instruments {
  readonly frames=new FrameWindow()
  debug=false
  private refresh=-1
  private sampled=-1
  private hintUntil=0
  private moved=false

  constructor(private readonly trip:Voyage,private readonly frame:BreakerFrame,private readonly rig:CameraRig) {
    el('ticks').innerHTML=Array.from({length:61},(_,i)=>
      '<path transform="rotate('+(-130+i*260/60)+' 90 90)" stroke="white" stroke-width="'+(i%5?1:2)+'" opacity="'+(i%5?.55:.98)+'" d="M90 4v'+(i%5?5:9)+'"/>').join('')
    el('compass').innerHTML=Array.from({length:72},(_,i)=>i%18?
      '<path transform="rotate('+i*5+')" stroke="white" opacity=".72" d="M0 -83v'+(i%3?4:8)+'"/>':'').join('')
  }
  reset() {
    this.frames.reset()
    this.sampled=this.refresh=-1
    this.moved=false
    this.hintUntil=0
  }
  message(s:string,now:number) {
    this.hintUntil=now+3
    set('notice',s)
  }
  draw(s:BoatState,now:number,force=false) {
    if(!force && now-this.refresh<85 && this.refresh>=0) return false
    this.refresh=now
    const {trip,frame,rig}=this
    const v=Math.hypot(s.velocity.x,s.velocity.z)
    const speed=knots(v)
    set('speed',String(speed))
    set('metric',Math.round(v*3.6)+' km/h')
    const percent=Math.min(1,speed/60)
    el('dial').setAttribute('stroke-dasharray',percent*100+' 100')
    el('needle').setAttribute('transform','rotate('+(-130+percent*260)+' 90 90)')
    set('gear',s.braking?'B':s.reverse?'R':s.throttle>.03?'D':'N')
    set('status',s.health<=0?'Engine out · R to reset':s.airborne?'Airborne':s.lip>.3?'Breaking lip':
      s.wash>.3?'Whitewater':s.braking?'Braking':s.reverse?'Reverse':s.trim>.5?'Boost':
      s.speed>11?'Planing':s.throttle>.05?'Under power':'Afloat')
    el('power').setAttribute('value',String(Math.abs(s.throttle)))
    el('trim').setAttribute('value',String(s.trim))
    set('distance',metres(trip.distance))
    set('best',knots(trip.best)+' kn')
    set('seaName',seas[frame.field.sea])
    set('mode',modes[trip.mode])
    const seconds=trip.mode==='free'?s.seconds:Math.ceil(Math.max(0,
      (trip.challenge?challengeSeconds:trialSeconds)-s.seconds))
    set('clock',duration(seconds))
    set('viewName',viewNames[rig.view])
    document.body.dataset.view=rig.view
    el('challenge').hidden=trip.mode==='free'
    el('integrity').hidden=!trip.challenge
    const seaButton=el('sea') as HTMLButtonElement
    seaButton.disabled=trip.mode!=='free'
    seaButton.title=seaButton.disabled?'Fixed sea for this event':'Change sea state'
    if(trip.mode!=='free') {
      if(trip.challenge) {
        el('health').setAttribute('value',String(s.health))
        el('energy').setAttribute('value',String(trip.energy))
        el('energy').classList.toggle('low',trip.energy<25)
        set('condition',s.capsized?'Capsized':'Hull '+Math.ceil(s.health)+'%')
        set('score',trip.score.toLocaleString()+' pts')
        set('range',trip.combo.toFixed(2)+'×')
      } else {
        const gate=trip.gates[trip.passed]
        set('score','Gate '+Math.min(trip.passed+1,trip.gates.length)+' / '+trip.gates.length)
        set('range',gate?metres(Math.hypot(gate.x-s.position.x,gate.z-s.position.z)):'Finish')
      }
      this.guidance(s)
    }
    if(this.sampled<0 || s.seconds-this.sampled>=.35) {
      this.sampled=s.seconds
      set('wave','≈ '+waveHeight(frame,s).toFixed(1)+' m')
    }
    this.moved ||= Math.abs(s.throttle)>.05
    el('notice').hidden=s.seconds>=this.hintUntil
    el('tips').hidden=!el('notice').hidden || (this.moved && s.seconds>2) || s.seconds>9
    el('debug').hidden=!this.debug
    this.chart(s)
    return true
  }

  private guidance(s:BoatState) {
    const {trip,frame}=this
    const {x,z}=s.position,q=s.rotation
    let target:{x:number,z:number}|undefined=trip.gates[trip.passed]
    let label='Gate '+(trip.passed+1)
    let feedback=s.tick<trip.until?trip.action:''
    if(trip.challenge) {
      const along=x*frame.fx+z*frame.fz
      const i=Math.floor((along-frame.travel(s.seconds))/period)
      const side=x*frame.fz-z*frame.fx
      const shoulder=side<0?-27:27
      target=frame.world(shoulder,frame.axis(shoulder,s.seconds,i).crest)
      label='Shoulder'
      if(!feedback) feedback=s.wash>.35?'Whitewater  ·  Steer clear':Math.abs(side)>80?'Return to the breakers':
        trip.ahead?'Outrunning the wash':trip.onCrest?'Crest ride':trip.onFace?'Steep face':
        s.airborne?'Space  ·  Brace for landing':s.throttle<.12?'Hold throttle to keep momentum':''
    }
    set('event',feedback)
    el('event').hidden=!feedback
    if(!target) { set('guide','Course complete');return }
    const heading=Math.atan2(-2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y))
    const angle=Math.atan2(target.x-x,z-target.z)-heading
    const diff=Math.atan2(Math.sin(angle),Math.cos(angle))
    const arrow=Math.abs(diff)<.15?'↑':Math.abs(diff)>2.6?'↶':diff<0?'↖':'↗'
    set('guide',arrow+'  '+(trip.challenge?label+'  '+metres(Math.hypot(target.x-x,target.z-z)):
      Math.abs(diff)>2.6?'Turn back':Math.abs(diff)<.15?'On course':diff<0?'Port  ·  Left':'Starboard  ·  Right'))
  }

  private chart(s:BoatState) {
    const {trip,frame}=this
    const q=s.rotation
    const rad=Math.atan2(-2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y))
    const bearing=Math.round(rad*180/Math.PI+360)%360
    set('bearing',String(bearing).padStart(3,'0')+'°')
    set('rose',points[Math.round(bearing/45)%8]!)
    el('ship').setAttribute('transform','rotate('+bearing+')')
    const {x,z}=s.position,scale=69/150
    let path=''
    for(let i=0;i<trip.trailCount;i+=2) {
      const a=trip.trail[(trip.head-1-i+trip.trail.length)%trip.trail.length]!
      path+=(i?'L':'M')+((a.x-x)*scale).toFixed(1)+' '+((a.z-z)*scale).toFixed(1)
    }
    el('track').setAttribute('d',path)
    // North is -Z. Only draw real breaker footprints inside the chart.
    path=''
    const index=Math.round((x*frame.fx+z*frame.fz-frame.travel(s.seconds))/period)
    if(s.breaking>.2) for(let i=index-1;i<=index+1;i++) {
      for(let a=-51;a<=51;a+=6) {
        const sample=frame.world(a,frame.axis(a,s.seconds,i).crest)
        path+=(a===-51?'M':'L')+((sample.x-x)*scale).toFixed(1)+' '+((sample.z-z)*scale).toFixed(1)
      }
    }
    el('crestLine').setAttribute('d',path)
    for(let i=0;i<2;i++) {
      const ring=trip.gates[trip.passed+i]
      const dot=el(i?'nextRing':'ring')
      dot.style.display=trip.mode==='trial' && ring?'':'none'
      if(trip.mode!=='trial' || !ring) continue
      const dx=ring.x-x, dz=ring.z-z
      const k=i?scale:Math.min(scale,61/Math.max(1,Math.hypot(dx,dz)))
      dot.setAttribute('cx',String(dx*k))
      dot.setAttribute('cy',String(dz*k))
    }
  }
}

// Local crest-to-trough estimate across the dominant 57 m wavelength.
// Query the upper surface so the folded crest contributes to the estimate.
export function waveHeight(frame:BreakerFrame,s:BoatState) {
  let low=Infinity,high=-Infinity
  for(let i=-10;i<=10;i++) {
    const d=frame.field.waves[0]!.wavelength*i/20
    const height=frame.support(s.position.x+d*frame.fx,100,s.position.z+d*frame.fz,s.seconds).height
    low=Math.min(low,height)
    high=Math.max(high,height)
  }
  return high-low
}
