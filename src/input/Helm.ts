import { idle, type Controls } from '../boat/BoatConfig'

const held = ['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space']

export class Helm {
  private keys=new Set<string>()
  readonly input:Controls={...idle}

  clear() {
    this.keys.clear()
    Object.assign(this.input,idle)
  }

  change(code:string,down:boolean) {
    if (down) this.keys.add(code)
    else this.keys.delete(code)
    const pressed=(a:string,b:string)=>this.keys.has(a)||this.keys.has(b)
    this.input.gas=pressed('KeyW','ArrowUp')
    this.input.brake=pressed('KeyS','ArrowDown')
    this.input.steer=Number(pressed('KeyD','ArrowRight'))-Number(pressed('KeyA','ArrowLeft'))
    this.input.boost=pressed('ShiftLeft','ShiftRight')
    this.input.brace=this.keys.has('Space')
  }

  bind(pause:(value?:boolean)=>void,reset:()=>void,paused:()=>boolean) {
    window.addEventListener('keydown',e=>{
      if(e.altKey || e.ctrlKey || e.metaKey) return
      if(e.code==='Escape'||e.code==='KeyR') {
        e.preventDefault()
        if(!e.repeat) {
          if(e.code==='Escape') pause()
          else reset()
        }
      } else if(held.includes(e.code)) {
        e.preventDefault()
        if(!paused()&&!e.repeat) this.change(e.code,true)
      }
    })
    window.addEventListener('keyup',e=>this.change(e.code,false))
    window.addEventListener('focus',()=>this.clear())
    window.addEventListener('blur',()=>pause(true))
    document.addEventListener('visibilitychange',()=>{
      this.clear()
      if(document.hidden) pause(true)
    })
  }
}
