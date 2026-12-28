import { BoatConfig } from '../boat/BoatConfig'
import type { Helm } from '../input/Helm'
import type { CameraRig,View } from './CameraRig'
import { viewNames } from './CameraRig'
import { duration, el, knots, metres, type Instruments } from './Instruments'
import { modes, type Mode, type ModeManager } from './ModeManager'
import { readRecords, persist, updateBest } from './Records'
import type { Outcome } from './Voyage'
import type { AudioMixer } from '../audio/AudioMixer'
import { buses,labels } from '../audio/Mix'

const input=(id:string)=>el(id) as HTMLInputElement
const lessons={
  free:'Explore at your own pace. Press T for sunset or storm, and C to switch views.',
  wave:'Keep momentum for two minutes. Steer towards the shoulders, carve across steep faces and outrun the whitewater.',
  trial:'Pass between the orange buoys in order. Aim at the number and watch for the next pair in teal.',
}
const tips={
  free:'Hold S to brake, then reverse. Press Space to brace or Shift with throttle for extra trim.',
  wave:'Hold W and follow the shoulder arrow. Boost with Shift into a climb, then ease off and land upright. Link carves and clean jumps within six seconds for up to 3×. Drifting away drains momentum.',
  trial:'Cross each gate from the starting side. Miss one? Circle back and approach it again before time runs out.',
}
const titles:Record<Outcome,string>={
  survived:'You survived',swamped:'Out of momentum',wrecked:'Hull disabled',timeout:'Time’s up',finished:'Course complete',
}
const split=(ticks:number)=>(ticks/BoatConfig.hz).toFixed(2)+' s'

export function download(game:ModeManager) {
  const file=new Blob([JSON.stringify(game.trace())],{type:'application/json'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download='bluewater-'+game.trip.mode+'-'+game.sim.state.tick+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

export class Menu {
  skipDelta=true
  private readonly dialog=el('overlay') as HTMLDialogElement
  private readonly launch=el('launch') as HTMLDialogElement
  private readonly canvas=document.querySelector('canvas')!
  private readonly records=readRecords(matchMedia('(prefers-reduced-motion: reduce)').matches)
  private fullscreenExit=false
  private readonly s
  private readonly trip
  get paused() { return this.game.phase!=='Playing' && this.game.phase!=='Loading' }

  constructor(private readonly helm:Helm,private readonly game:ModeManager,private readonly rig:CameraRig,
              private readonly hud:Instruments,private readonly cue:AudioMixer,private readonly reset:()=>void) {
    this.s=game.sim.state
    this.trip=game.trip
    const pref=this.records
    game.nextCourse=pref.nextCourse
    const reduced=input('reduced'), slider=input('sensitivity'), sounds=input('sounds')
    reduced.checked=pref.reduced
    const flashes=input('reduceFlash')
    flashes.checked=pref.reduceFlash
    sounds.checked=pref.sounds
    const soft=input('reducedSound')
    soft.checked=pref.reducedSound
    slider.value=String(pref.speed)
    const apply=()=>{
      rig.reduced=pref.reduced=reduced.checked
      game.sky.reduceFlash=pref.reduceFlash=flashes.checked
      pref.sounds=sounds.checked
      pref.reducedSound=soft.checked
      cue.configure(pref)
      pref.speed=slider.valueAsNumber
      rig.sensitivity=pref.speed/100
      el('multiplier').textContent=rig.sensitivity.toFixed(2)+'×'
      persist(pref)
    }
    for(const bus of buses) {
      const label=document.createElement('label'),level=document.createElement('input'),value=document.createElement('output')
      label.htmlFor=level.id='mix-'+bus
      label.textContent=labels[bus]
      level.type='range'
      level.value=String(pref.levels[bus])
      value.htmlFor.add(level.id)
      value.value=level.value+'%'
      level.oninput=()=>{
        value.value=level.value+'%'
        pref.levels[bus]=level.valueAsNumber
        apply()
      }
      el('mix').append(label,level,value)
    }
    apply()
    for(const option of [slider,sounds,soft,reduced,flashes]) option.oninput=apply
    for(const id of ['gps','weather','sea']) el(id).addEventListener('click',()=>cue.ui())
    this.launch.oncancel=e=>e.preventDefault()
    const choices=Array.from(this.launch.querySelectorAll<HTMLButtonElement>('[data-mode]'))
    choices.forEach((button,i)=>{
      const mode=button.dataset.mode as Mode
      button.onclick=()=>this.start(mode)
      button.onfocus=button.onmouseenter=()=>{el('lesson').textContent=lessons[mode]}
      button.onmouseleave=()=>{
        const active=choices.find(b=>b===document.activeElement)
        if(active) el('lesson').textContent=lessons[active.dataset.mode as Mode]
      }
      button.onkeydown=e=>{
        if(e.key!=='ArrowDown' && e.key!=='ArrowUp') return
        e.preventDefault()
        choices[(i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length]!.focus()
      }
    })
    el('trace').onclick=()=>download(game)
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
    el('reset').onclick=()=>this.start(this.trip.mode)
    el('modeSwitch').onclick=()=>this.select()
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
    helm.bind(value=>value===undefined?this.toggle():this.pause(value),()=>{if(game.phase!=='Menu') this.start(this.trip.mode)},()=>this.paused)
    rig.bind(this.canvas,()=>this.paused)
    // Direct Free Ride links skip the menu's activation gesture.
    const activate=(e:Event)=>{
      if(e.isTrusted && !this.paused && cue.state!=='running') cue.unlock()
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden) cue.quiet()})
    window.addEventListener('pointerdown',activate)
    // The mode button closes its dialog before this trusted click bubbles.
    // A direct URL has no such click, even after a same-origin navigation.
    window.addEventListener('click',activate)
    window.addEventListener('keydown',e=>{
      if(e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
      if(e.code==='KeyF') void this.fullscreen()
      if(e.code==='KeyM' && (game.phase==='Playing'||game.phase==='Paused')) {
        sounds.checked=!sounds.checked
        apply()
        if(sounds.checked) cue.ui()
        hud.message(sounds.checked?'Sound on':'Muted  ·  M to unmute',this.s.seconds)
      }
      if(this.paused) return
      activate(e)
      if(e.code==='KeyC') this.setView()
      if(e.code==='KeyT' && this.trip.mode==='free') el('weather').click()
      if(e.code==='KeyN' && this.trip.mode==='free') el('gps').click()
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
    if(this.game.phase==='Paused' && !el('preferences').hidden) this.home()
    else if(this.game.phase==='Results') this.select()
    else this.pause(!this.paused)
  }

  private home() {
    const {trip,s}=this
    const finished=trip.finished
    el('title').textContent=trip.outcome?titles[trip.outcome]:'Ride paused'
    el('preferences').hidden=true
    el('mainMenu').hidden=false
    el('resume').hidden=el('settings').hidden=finished
    el('result').hidden=!finished
    el('reset').textContent=finished?'Play again   (R)':'Restart   (R)'
    el('rules').textContent=tips[trip.mode]+(trip.mode==='free'?' Press N to navigate to the lighthouse, buoy channel or stone arch.':'')
    el('summary').textContent=modes[trip.mode]+'  ·  '+duration(s.seconds)+'  ·  '+metres(trip.distance)+
      (finished && trip.challenge?'':'  ·  '+knots(trip.best)+' kn')
    el(finished?'reset':'resume').focus()
    this.dialog.scrollTop=0
  }

  private clear() {
    this.skipDelta=true
    this.helm.clear()
    this.rig.clear()
    this.hud.frames.reset()
    el('lights').hidden=true
  }

  select() {
    this.clear()
    this.cue.quiet()
    this.dialog.close()
    this.game.menu()
    this.reset()
    const saves=this.records
    el('waveBest').textContent='2 min survival'+(saves.wave?'  ·  Best '+saves.wave.toLocaleString()+' pts':'')
    el('trialBest').textContent='8 gates  ·  '+(saves.trial?'Best '+split(saves.trial):'60 seconds')
    el('lesson').textContent=lessons.wave
    this.launch.showModal()
    el('pickWave').focus()
  }

  start(mode:Mode) {
    if(this.game.phase==='Recovery' || this.game.phase==='Loading') return
    this.clear()
    this.launch.close()
    this.dialog.close()
    this.game.start(mode)
    if(mode==='trial') {
      this.records.nextCourse=this.game.nextCourse
      persist(this.records)
    }
    this.reset()
    document.title='BLUEWATER · '+modes[mode]
    this.canvas.focus({preventScroll:true})
    this.cue.start()
    if(mode!=='free') this.hud.message(mode==='wave'?'Hold W  ·  Follow the shoulder  ·  Shift to boost':
      'Hold W  ·  Aim between the orange buoys',1)
  }

  pause(next:boolean) {
    if(next && this.game.phase==='Loading') this.game.ready()
    if(this.game.phase!==(next?'Playing':'Paused')) return
    this.clear()
    this.game.pause(next)
    if(next) {
      this.cue.quiet()
      this.dialog.showModal()
      this.home()
    } else {
      this.dialog.close()
      this.canvas.focus({preventScroll:true})
      this.cue.resume()
      this.cue.ui()
    }
  }

  results() {
    this.clear()
    const {trip,s,records}=this
    const best=updateBest(records,trip)
    const saved=persist(records)
    const wave=trip.challenge
    const win=trip.outcome==='finished' || trip.outcome==='survived'
    this.cue.finish(win)
    const stat=wave?records.wave.toLocaleString()+' pts':split(records.trial)
    el('total').textContent=wave?trip.score.toLocaleString()+' pts':win?split(s.tick):trip.passed+' / '+trip.gates.length+' gates'
    el('record').textContent=(best?'New personal best':win?'Personal best  ·  '+stat:
      trip.outcome==='timeout'?'Cross all eight gates in 60 seconds.':'Try linking clean landings to rebuild momentum.')+
      (saved?'':'  ·  Saved for this tab only')
    const rows=el('breakdown')
    rows.replaceChildren()
    function row(name:string,value:string) {
      const dt=document.createElement('dt'),dd=document.createElement('dd')
      dt.textContent=name
      dd.textContent=value
      rows.append(dt,dd)
    }
    if(wave) {
      row('Scored distance',metres(trip.scoredDistance))
      row('Scored top speed',knots(trip.scoredSpeed)+' kn')
      row('Steep face',split(trip.faceTicks))
      row('Near crest',split(trip.crestTicks))
      row('Controlled air',split(trip.airTicks))
      row('Clean landings',String(trip.landings))
      row('Best combo',trip.maxCombo.toFixed(2)+'×')
      row('Crashes',String(trip.crashes))
    } else trip.splits.forEach((time,i)=>row('Gate '+(i+1),split(time)))
    this.dialog.showModal()
    this.home()
  }

  lights() {
    const {game}=this
    const show=game.phase==='Playing' && this.trip.mode!=='free' && this.s.seconds<.66
    const lights=el('lights')
    lights.hidden=!show
    if(show) {
      const text=game.countdown?String(Math.ceil(game.countdown/BoatConfig.hz)):'GO'
      if(lights.textContent!==text) lights.textContent=text
    }
  }

  private setView(view?:View) {
    if(view) this.rig.select(view)
    else this.rig.cycle()
    this.cue.ui()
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
