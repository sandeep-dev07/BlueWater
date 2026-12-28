import { idle, type Controls } from '../boat/BoatConfig'

const held = ['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space']

export function gameFocus() {
  return document.hasFocus() && !!document.activeElement?.matches('canvas, #hud button, #touch button')
}

export class Helm {
  private keys=new Set<string>()
  readonly input:Controls={...idle}

  clear() {
    this.keys.clear()
    Object.assign(this.input,idle)
    document.querySelectorAll('#touch .held').forEach(b=>b.classList.remove('held'))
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

  bind(pause:(value?:boolean)=>void,reset:()=>void,paused:()=>boolean,signal:AbortSignal) {
    const touch=document.getElementById('touch')
    if(touch && matchMedia('(pointer: coarse)').matches) {
      touch.hidden=false
      touch.querySelectorAll<HTMLButtonElement>('[data-key]').forEach(button=>{
        const code=button.dataset.key!
        button.onpointerdown=e=>{
          if(paused()) return
          e.preventDefault()
          button.setPointerCapture(e.pointerId)
          button.classList.add('held')
          this.change(code,true)
        }
        button.onlostpointercapture=()=>{
          button.classList.remove('held')
          this.change(code,false)
        }
      })
    }
    window.addEventListener('keydown',e=>{
      if(e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || !document.hasFocus()) return
      if(paused()) {
        // Native dialog cancellation handles Escape, including on range and select inputs.
        if(e.code==='KeyR' && !e.repeat && document.activeElement?.closest('#mainMenu')) reset()
        return
      }
      if(!gameFocus()) return
      if(e.code==='Escape'||e.code==='KeyR') {
        e.preventDefault()
        if(!e.repeat) {
          if(e.code==='Escape') pause()
          else reset()
        }
      } else if(held.includes(e.code)) {
        if(e.code==='Space' && e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        if(!e.repeat) this.change(e.code,true)
      }
    },{signal})
    window.addEventListener('keyup',e=>this.change(e.code,false),{signal})
    window.addEventListener('focus',()=>this.clear(),{signal})
    window.addEventListener('blur',()=>{this.clear();pause(true)},{signal})
    document.addEventListener('visibilitychange',()=>{
      this.clear()
      if(document.hidden) pause(true)
    },{signal})
  }
}
