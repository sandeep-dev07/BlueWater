import { Vector3, type Object3D, type PerspectiveCamera } from 'three/webgpu'
import { limit, saturate } from '../boat/BoatConfig'
import { period, width, type BreakerFrame } from '../ocean/BreakingWave'
import { region } from '../world/WorldSeed'
import { gameFocus } from '../input/Helm'

export const views=['chase','close','helm','drone'] as const
export type View=typeof views[number]
export const viewNames={chase:'Chase',close:'Low chase',helm:'Helm',drone:'Drone'}
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n))
const tau=2*Math.PI

// Closed-form solution of x'' + 2ωx' + ω²(x − goal) = 0. Never integrate
// across a camera cut, a reset, or time spent in the pause menu.
export class Spring {
  value=0
  rate=0

  to(goal:number,omega:number,dt:number,cut=false) {
    if(cut) {
      this.value=goal
      this.rate=0
    } else if(dt>0) {
      const offset=this.value-goal
      const c=this.rate+omega*offset
      const decay=Math.exp(-omega*dt)
      this.value=goal+(offset+c*dt)*decay
      this.rate=(this.rate-omega*c*dt)*decay
    }
    return this.value
  }

  angle(goal:number,omega:number,dt:number,cut:boolean) {
    if(!cut) goal+=tau*Math.round((this.value-goal)/tau)
    return this.to(goal,omega,dt,cut)
  }

  floor(min:number) {
    if(this.value<min) {
      this.value=min
      this.rate=Math.max(0,this.rate)
    }
    return this.value
  }
}

export class CameraRig {
  view:View='chase'
  reduced=false
  sensitivity=1
  clearance=0
  readonly eye=new Vector3()
  private readonly direction=new Vector3()
  private readonly heave=new Spring()
  private readonly lift=new Spring()
  private readonly heading=new Spring()
  private readonly pitch=new Spring()
  private readonly roll=new Spring()
  private readonly zoom=new Spring()
  private readonly radius=new Spring()
  private readonly elevation=new Spring()
  private cut=true
  private azimuth=0
  private tilt=.56
  private range=23
  private course=0
  private dragId=-1
  private keys=new Set<string>()

  constructor(public socket:Object3D) {}

  select(view:View) {
    this.clear()
    this.view=view
    this.cut=true
    this.tilt=.56
    this.range=23
    this.azimuth=this.course-.75
  }

  cycle() { this.select(views[(views.indexOf(this.view)+1)%views.length]!) }
  reset() { this.select('chase') }
  clear() { this.keys.clear(); this.dragId=-1 }

  orbit(dx:number,dy:number,zoom=0) {
    if(this.view!=='drone') return
    this.azimuth-=dx*this.sensitivity*.005
    this.tilt=clamp(this.tilt+dy*this.sensitivity*.004,.20,1.35)
    this.range=clamp(this.range*Math.exp(zoom*.001*this.sensitivity),12,34)
  }

  bind(canvas:HTMLCanvasElement,paused:()=>boolean,signal:AbortSignal) {
    const active=()=>this.view==='drone' && !paused()
    let x=0,y=0
    canvas.addEventListener('pointerdown',e=>{
      if(!active() || e.button!==0) return
      this.dragId=e.pointerId
      canvas.setPointerCapture(e.pointerId)
      x=e.clientX
      y=e.clientY
    },{signal})
    canvas.addEventListener('pointermove',e=>{
      if(!active() || this.dragId!==e.pointerId) return
      this.orbit(e.clientX-x,e.clientY-y)
      x=e.clientX
      y=e.clientY
    },{signal})
    canvas.addEventListener('lostpointercapture',()=>{this.dragId=-1},{signal})
    canvas.addEventListener('wheel',e=>{
      if(!active() || e.ctrlKey) return
      e.preventDefault()
      this.orbit(0,0,limit(e.deltaY*(e.deltaMode===1?16:1),250))
    },{passive:false,signal})
    window.addEventListener('keydown',e=>{
      if(active() && gameFocus() && !e.ctrlKey && !e.metaKey && !e.altKey &&
          ['KeyI','KeyJ','KeyK','KeyL','Equal','Minus'].includes(e.code)) {
        e.preventDefault()
        if(!e.repeat) this.keys.add(e.code)
      }
    },{signal})
    window.addEventListener('keyup',e=>this.keys.delete(e.code),{signal})
    window.addEventListener('blur',()=>this.clear(),{signal})
  }

  follow(camera:PerspectiveCamera,hull:Object3D,frame:BreakerFrame,t:number,speed:number,dt:number) {
    const p=hull.position, q=hull.quaternion
    const front=this.direction.set(0,0,-1).applyQuaternion(q)
    if(Math.abs(front.y)<.97) this.course=Math.atan2(-front.x,-front.z)
    const cut=this.cut, calm=this.reduced
    const helm=this.view==='helm', low=this.view==='close', drone=this.view==='drone'
    const run=saturate(Math.abs(speed)/24)
    if(drone && this.keys.size) {
      const held=(key:string)=>Number(this.keys.has(key))
      this.orbit((held('KeyL')-held('KeyJ'))*dt*310,(held('KeyI')-held('KeyK'))*dt*235,
        (held('Minus')-held('Equal'))*dt*900)
    }

    // Spring the polar arm in the moving hull frame, so surge can't drive
    // the camera into the motor or leave the subject behind during a turn.
    const yaw=this.heading.angle(drone?this.azimuth:this.course,drone?12:helm?28:15,dt,cut)
    const sn=Math.sin(yaw), cs=Math.cos(yaw)
    const base=helm?72:drone?46:low?59:55
    const fov=this.zoom.to(base+(calm||drone?0:run*(helm?2:4)),7,dt,cut)
    if(Math.abs(camera.fov-fov)>.002 || cut) {
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
    const pos=camera.position
    let desiredPitch=0, bank=0
    if(helm) {
      // Never lag the moving socket through the windshield. Only the
      // clearance correction, view angles and FOV have independent springs.
      this.socket.getWorldPosition(this.eye)
      pos.copy(this.eye)
      const surface=this.floor(frame,pos.x,pos.z,t)
      const required=Math.max(0,surface+.34-pos.y)
      const ahead=this.approach(frame,pos,t,speed,surface)
      const lift=Math.max(required,ahead+.38-pos.y)
      this.lift.to(lift,lift>this.lift.value?24:calm?10:14,dt,cut)
      const extra=this.lift.floor(required)
      pos.y+=extra
      this.clearance=pos.y-surface
      const pitch=Math.asin(limit(front.y,1))
      desiredPitch=-.105+limit(pitch*(calm?.32:.66),.52)-Math.min(.42,Math.atan(extra/5))
      const sideY=2*(q.x*q.y+q.w*q.z)
      bank=calm?0:limit(sideY*.21,.073)
    } else {
      const tilt=this.elevation.to(this.tilt,11,dt,cut)
      const length=this.radius.to(drone?this.range:low?7.55+run*.42:10.65+run*.95,9,dt,cut)
      const distance=drone?Math.cos(tilt)*length:length
      pos.x=p.x+sn*distance
      pos.z=p.z+cs*distance
      const center=this.heave.to(p.y,calm?9:15,dt,cut)
      const height=drone?length*Math.sin(tilt):low?1.68+run*.36:3.43+run*.59
      // The arm is always outside the hull bounds. Trace the eye-to-boat
      // segment for the moving wall or a trailing wave masking the stern.
      const aim=p.y+(low?.67:drone?.28:.9)
      let rise=center+height
      // A lip can cross the arm while both the eye and hull are clear.
      // Trace the moving sightline one spring response ahead near a fold.
      const along=p.x*frame.fx+p.z*frame.fz-frame.travel(t)
      const nearFold=frame.field.breaking>.35 && Math.abs(along-period*Math.round(along/period))<distance+36 &&
        Math.abs(p.x*frame.fz-p.z*frame.fx)<width+distance+8
      const dx=-Math.sin(this.course)*speed*.21,dz=-Math.cos(this.course)*speed*.21
      for(let i=nearFold?2:3;i<=7;i++) {
        const u=i/8
        const x=p.x+sn*distance*u,z=p.z+cs*distance*u
        const h=Math.max(frame.support(x,100,z,t).height,region.ground(x,z))
        rise=Math.max(rise,aim+(h+.38-aim)/u)
        if(nearFold) {
          const ahead=frame.support(x+dx,100,z+dz,t+.21).height
          rise=Math.max(rise,aim+(ahead-.48-aim)/u)
        }
      }
      const surface=this.floor(frame,pos.x,pos.z,t)
      const minY=Math.max(surface+.74,p.y+(low?1.35:2.05),p.y-3.15*front.y+1.15)
      const ceiling=p.y+(drone?36:low?8:11)
      const ahead=this.approach(frame,pos,t,speed,surface)
      const goal=Math.max(minY,ahead+.81,Math.min(ceiling,rise))
      // The sightline can jump between branches of an overhang. Limit
      // discretionary crane motion, never the hard clearance at the eye.
      const prior=this.lift.value
      const rate=calm?13:21
      this.lift.to(goal,goal>prior?13:calm?7:10,dt,cut)
      if(!cut) {
        this.lift.value=prior+limit(this.lift.value-prior,rate*dt)
        this.lift.rate=limit(this.lift.rate,rate)
      }
      pos.y=this.lift.floor(minY)
      if(drone) {
        // Keep the orbit arm below the soffit as it enters the arch.
        const arch=region.islands[2]!
        for(let i=0;i<=8;i++) {
          const u=i/8,dx=p.x+sn*distance*u-arch.x+10,dz=p.z+cs*distance*u-arch.z-4
          const lateral=saturate((24-Math.abs(dx))/10)
          if(lateral && Math.abs(dz)<31) {
            const roof=Math.max(10,19-.016*dz*dz)
            pos.y=Math.max(minY,pos.y-lateral*Math.max(0,pos.y-roof))
          }
        }
      }
      this.clearance=pos.y-surface
      const angle=Math.atan2(aim-pos.y,distance)
      // Aim at the hull even on a sudden clearance correction. Smooth the
      // framing offset instead of letting a lagging view lose the subject.
      desiredPitch=angle+(drone?.016:low?.049:.042)
    }
    let pitch=this.pitch.to(desiredPitch,helm?(calm?9:18):20,dt,cut)
    if(!helm) pitch=desiredPitch+limit(pitch-desiredPitch,.066)
    camera.rotation.set(pitch,yaw,this.roll.to(bank,10,dt,cut),'YXZ')
    this.cut=false
  }

  private floor(frame:BreakerFrame,x:number,z:number,time:number) {
    // Use the upper branch of an overhang. Check the adjacent water as
    // well, allowing for mesh interpolation and the camera near plane.
    const a=.33*frame.fx,b=.33*frame.fz
    return Math.max(region.ground(x,z),frame.support(x,100,z,time).height,
      frame.support(x+a,100,z+b,time).height,frame.support(x-a,100,z-b,time).height)
  }

  private approach(frame:BreakerFrame,eye:Vector3,t:number,speed:number,surface:number) {
    // The upper branch of a folded lip can rise several metres in one
    // sample. Look ahead only near a breaker, before that discontinuity.
    if(frame.field.breaking<.35) return surface
    const side=eye.x*frame.fz-eye.z*frame.fx
    const along=eye.x*frame.fx+eye.z*frame.fz-frame.travel(t)
    if(Math.abs(side)>width+10 || Math.abs(along-period*Math.round(along/period))>40) return surface
    const dx=-Math.sin(this.course)*speed,dz=-Math.cos(this.course)*speed
    let goal=surface
    for(let j=1;j<=10;j++) {
      const lead=j*.05
      const y=frame.support(eye.x+dx*lead,100,eye.z+dz*lead,t+lead).height
      goal=Math.max(goal,y-lead*(2+24*lead))
    }
    return goal
  }
}
