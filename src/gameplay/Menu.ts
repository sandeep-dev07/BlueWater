import type { BoatState } from '../boat/BoatState'
import type { Helm } from '../input/Helm'
import type { CameraRig,View } from './CameraRig'
import { viewNames } from './CameraRig'
import { duration, el, knots, metres, type Instruments } from './Instruments'
import type { GateCue, Voyage } from './Voyage'

const input=(id:string)=>el(id) as HTMLInputElement

export class Menu {
  paused=false
  skipDelta=true
  private readonly dialog=el('overlay') as HTMLDialogElement
  private readonly canvas=document.querySelector('canvas')!
  private fullscreenExit=false
  constructor(private readonly helm:Helm,private readonly trip:Voyage,private readonly rig:CameraRig,
              private readonly hud:Instruments,private readonly s:BoatState,private readonly cue:GateCue,
              reset:(challenge?:boolean)=>void) {
    const reduced=input('reduced'), slider=input('sensitivity'), sounds=input('sounds')
    reduced.checked=matchMedia('(prefers-reduced-motion: reduce)').matches
    try {
      const pref=JSON.parse(localStorage.getItem('bluewater.view')??'{}')
      if(typeof pref.reduced==='boolean') reduced.checked=pref.reduced
      if(typeof pref.sounds==='boolean') sounds.checked=pref.sounds
      if(Number.isFinite(pref.speed)) slider.value=String(pref.speed)
    } catch { /* Settings remain usable when browser storage is disabled. */ }
    const apply=()=>{
      rig.reduced=reduced.checked
      rig.sensitivity=slider.valueAsNumber/100
      el('multiplier').textContent=rig.sensitivity.toFixed(2)+'×'
    }
    apply()
    for(const option of [slider,sounds,reduced]) option.oninput=()=>{
      apply()
      try {
        localStorage.setItem('bluewater.view',JSON.stringify({
          reduced:rig.reduced,sounds:sounds.checked,speed:slider.valueAsNumber,
        }))
      } catch { /* In-memory preference only. */ }
    }
    const view=el('view') as HTMLSelectElement
    view.onchange=()=>this.setView(view.value as View)
    input('stats').onchange=()=>{hud.debug=input('stats').checked}
    this.dialog.oncancel=e=>{e.preventDefault();this.toggle()}
    el('settings').onclick=()=>{
      el('mainMenu').hidden=true
      el('preferences').hidden=false
      el('title').textContent='Settings'
      view.value=rig.view
      view.focus()
    }
    el('back').onclick=()=>this.home()
    el('pause').onclick=()=>this.pause(true)
    el('resume').onclick=()=>this.pause(false)
    el('reset').onclick=()=>reset()
    el('modeSwitch').onclick=()=>reset(!trip.challenge)
    el('camera').onclick=()=>{
      this.setView()
      this.canvas.focus()
    }
    el('fullscreen').onclick=()=>void this.fullscreen()
    document.addEventListener('fullscreenchange',()=>{
      el('fullscreen').textContent=document.fullscreenElement?'Exit fullscreen':'Enter fullscreen'
      if(!document.fullscreenElement && !this.fullscreenExit && !this.paused) this.pause(true)
      this.fullscreenExit=false
    })
    helm.bind(value=>value===undefined?this.toggle():this.pause(value),()=>reset(),()=>this.paused)
    rig.bind(this.canvas,()=>this.paused)
    window.addEventListener('keydown',e=>{
      if(e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
      if(e.code==='KeyF') void this.fullscreen()
      if(this.paused) return
      if(e.code==='KeyC') this.setView()
      if(e.code==='KeyH') {
        document.body.classList.toggle('clean')
        this.canvas.focus()
      }
      if(e.code==='KeyP') {
        hud.debug=!hud.debug
        input('stats').checked=hud.debug
        if(hud.debug) document.body.classList.remove('clean')
      }
    })
  }

  private toggle() {
    if(this.paused && !el('preferences').hidden) this.home()
    else if(!this.trip.finished) this.pause(!this.paused)
  }

  private home() {
    const finished=this.trip.finished
    el('title').textContent=finished?'Run complete':'Ride paused'
    el('preferences').hidden=true
    el('mainMenu').hidden=false
    el('resume').hidden=finished
    el('reset').textContent=finished?'Run again':'Reset ride   (R)'
    el('modeSwitch').textContent=this.trip.challenge?'Return to free ride':'Start ring run'
    const score=this.trip.challenge?this.trip.score+' rings  ·  ':''
    el('summary').textContent=score+duration(this.s.seconds)+'  ·  '+metres(this.trip.distance)+
      '  ·  Best '+knots(this.trip.best)+' kn'
    el(finished?'reset':'resume').focus()
    this.dialog.scrollTop=0
  }

  pause(next:boolean) {
    this.skipDelta=true
    this.helm.clear()
    this.rig.clear()
    this.hud.frames.reset()
    this.paused=next
    document.body.dataset.paused=String(next)
    if(next) {
      this.cue.quiet()
      if(!this.dialog.open) {
        this.dialog.showModal()
        this.home()
      }
    } else {
      this.dialog.close()
      this.canvas.focus({preventScroll:true})
      if(!this.trip.challenge || !input('sounds').checked) this.cue.quiet()
      this.cue.unlock(this.trip.challenge && input('sounds').checked)
    }
  }

  private setView(view?:View) {
    if(view) this.rig.select(view)
    else this.rig.cycle()
    this.hud.message(this.rig.view==='drone'?'Drag to orbit  ·  Scroll to zoom':viewNames[this.rig.view],this.s.seconds)
    this.hud.draw(this.s,performance.now(),true)
  }

  private async fullscreen() {
    el('fullStatus').textContent=''
    try {
      if(document.fullscreenElement) {
        this.fullscreenExit=true
        await document.exitFullscreen()
      } else await document.documentElement.requestFullscreen()
    } catch {
      this.fullscreenExit=false
      const text='Fullscreen unavailable. Try the browser fullscreen key.'
      el('fullStatus').textContent=text
      this.hud.message(text,this.s.seconds)
    }
  }
}
