import type { PerspectiveCamera } from 'three/webgpu'
import type { ModeManager } from '../gameplay/ModeManager'
import type { View } from '../gameplay/CameraRig'
import type { WakeTrail } from '../ocean/WakeTrail'
import { BoatConfig } from '../boat/BoatConfig'
import { Soundscape, type Emitter } from './Soundscape'
import { buildBank,effects,prepareSamples,type Bank,type Effect,type Samples } from './Effects'
import { buses,channels,levels,limiterCurve,type Levels,type Bus } from './Mix'
import processorURL from './processor.ts?worker&url'

type Options={sounds:boolean,reducedSound:boolean,levels:Levels}
type Strip={level:GainNode,pan:StereoPannerNode}
type Voice=Strip & {source:AudioBufferSourceNode,point:Emitter|undefined,volume:number,id:Effect}
export const voiceLimit=14
function ease(param:AudioParam,value:number,t:number,lag=.026) {
  param.setTargetAtTime(value,t,lag)
}

class Graph {
  readonly bus={} as Record<Bus,GainNode>
  readonly sources:AudioWorkletNode
  readonly bank:Bank
  readonly voices=new Set<Voice>()
  private readonly free:Strip[]=[]
  readonly stems:{level:GainNode,pan:StereoPannerNode,point:Emitter}[]=[]
  readonly engine:BiquadFilterNode
  readonly listener:BiquadFilterNode
  readonly gate:GainNode
  readonly stats={peak:0,maxPeak:0,rms:0,highWater:0,events:{} as Partial<Record<Effect,number>>}
  private last:Partial<Record<Effect,number>>={}
  private stream?:MediaStream
  constructor(readonly ctx:AudioContext,readonly scene:Soundscape,bench:boolean,samples:Samples|undefined) {
    this.bank=buildBank(ctx,samples)
    // Buffer sources are one-shot by design. Reuse their panners, gain
    // controls and PCM across every collision, restart and mode change.
    for(let i=0;i<voiceLimit;i++) {
      const level=ctx.createGain(),pan=ctx.createStereoPanner()
      pan.connect(level)
      this.free.push({level,pan})
    }
    this.sources=new AudioWorkletNode(ctx,'bluewater-sources',{
      numberOfInputs:0,numberOfOutputs:channels.length,outputChannelCount:channels,
    })
    this.engine=ctx.createBiquadFilter()
    this.listener=ctx.createBiquadFilter()
    this.engine.Q.value=this.listener.Q.value=-4
    this.gate=ctx.createGain()
    this.gate.gain.value=0
    // Never expose the native unity gain during a saved-muted startup.
    for(const b of buses) {
      this.bus[b]=ctx.createGain()
      this.bus[b].gain.value=0
    }
    this.listener.connect(this.bus.master)
    for(const b of buses) if(b!=='master') this.bus[b].connect(b==='ui'?this.bus.master:this.listener)
    const place=(index:number,point:Emitter,dest:AudioNode)=>{
      const level=ctx.createGain(),pan=ctx.createStereoPanner()
      level.gain.value=0
      this.sources.connect(pan,index).connect(level).connect(dest)
      this.stems.push({level,pan,point})
    }
    place(0,scene.engine,this.engine)
    this.engine.connect(this.bus.engine)
    this.sources.connect(this.bus.ocean,1)
    place(2,scene.breaker,this.bus.ocean)
    this.sources.connect(this.bus.weather,3)
    place(4,scene.shore,this.bus.wildlife)
    place(5,scene.waterfall,this.bus.wildlife)
    place(6,scene.distant,this.bus.wildlife)

    const comp=ctx.createDynamicsCompressor(),limit=ctx.createWaveShaper()
    comp.threshold.value=-14
    comp.knee.value=12
    comp.ratio.value=4
    comp.attack.value=.004
    comp.release.value=.18
    limit.curve=limiterCurve()
    this.bus.master.connect(comp).connect(limit).connect(this.gate)
    let output:AudioNode=this.gate
    if(bench) {
      const meter=new AudioWorkletNode(ctx,'bluewater-meter',{outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'})
      meter.port.onmessage=({data})=>{
        this.stats.peak=data.peak
        this.stats.maxPeak=Math.max(this.stats.maxPeak,data.peak)
        this.stats.rms=data.rms
      }
      output=this.gate.connect(meter)
      if(new URLSearchParams(location.search).has('capture')) {
        const dest=ctx.createMediaStreamDestination()
        output.connect(dest)
        this.stream=dest.stream
        Object.assign(window,{bluewaterAudio:this.stream})
      }
    }
    output.connect(ctx.destination)
  }
  mix(options:Options) {
    const t=this.ctx.currentTime
    for(const b of buses) {
      const gain=b==='master'?(!options.sounds?0:options.reducedSound?.49:1):1
      ease(this.bus[b].gain,gain*options.levels[b]/100,t,.012)
    }
  }
  update(reduced:boolean) {
    const t=this.ctx.currentTime,s=this.scene
    this.sources.port.postMessage({type:'drive',values:s.drive})
    ease(this.listener.frequency,Math.min(s.cutoff,reduced?5200:20000,this.ctx.sampleRate*.48),t,.048)
    ease(this.engine.frequency,s.engineCutoff,t)
    for(const v of this.stems) {
      ease(v.level.gain,v.point===s.engine?s.engineGain:v.point.gain,t)
      ease(v.pan.pan,v.point.pan,t)
    }
    for(const v of this.voices) if(v.point) {
      ease(v.level.gain,v.volume*v.point.gain,t)
      ease(v.pan.pan,v.point.pan,t)
    }
  }
  sound(id:Effect,volume:number,point?:Emitter) {
    const ctx=this.ctx,t=ctx.currentTime,b=effects[id][0]
    if(!this.free.length || t-(this.last[id]??-1)<(id==='knock'?.43:id==='slap'?.17:.06)) return
    this.last[id]=t
    const source=ctx.createBufferSource(),{level,pan}=this.free.pop()!
    source.buffer=this.bank[id]
    if(b!=='ui') source.playbackRate.value=.925+.15*Math.random()
    level.gain.cancelScheduledValues(t).setValueAtTime(volume*(point?.gain??1),t)
    pan.pan.cancelScheduledValues(t).setValueAtTime(point?.pan??0,t)
    source.connect(pan)
    level.connect(this.bus[b])
    const v={source,level,pan,point,volume,id}
    this.voices.add(v)
    const {stats}=this
    stats.highWater=Math.max(stats.highWater,this.voices.size)
    stats.events[id]=(stats.events[id]??0)+1
    source.onended=()=>this.remove(v)
    source.start()
  }
  private remove(v:Voice) {
    v.source.onended=null
    v.source.disconnect()
    v.level.disconnect()
    this.voices.delete(v)
    this.free.push({level:v.level,pan:v.pan})
  }
  clear(fade=false) {
    const t=this.ctx.currentTime
    for(const v of this.voices) {
      if(fade && this.ctx.state==='running') {
        v.point=undefined
        ease(v.level.gain,0,t,.004)
        v.source.stop(t+.024)
        continue
      }
      v.source.stop()
      this.remove(v)
    }
    this.last={}
  }
  dispose() {
    this.clear()
    this.sources.port.close()
    this.sources.disconnect()
    for(const track of this.stream?.getTracks()??[]) track.stop()
  }
}

// The graph belongs to the page, not a ride. Output-device switches use the
// browser's default sink, and interruption recovery resumes the same context.
export class AudioMixer {
  private ctx?:AudioContext
  private graph?:Graph
  private samples:Samples|undefined
  private options:Options={levels:levels(),sounds:true,reducedSound:false}
  private readonly scene=new Soundscape()
  private playing=false
  private ignitionPending=false
  private failed=false
  private builds=0
  private countdown=-1
  private next=0
  private bell=1
  private gull=2
  private pod=5
  private thunder=0
  private timer=0
  private endTimer=0
  private view:View='chase'
  constructor(private readonly bench:boolean) {}
  async preload() {this.samples=await prepareSamples()}
  get state() {return this.failed?'unavailable':this.ctx?.state??'locked'}
  get active() {
    if(!this.graph || !this.playing || !this.options.sounds) return false
    for(const v of this.graph.voices) if(v.id==='ping'||v.id==='knock') return true
    return false
  }
  profile() {
    const s=this.scene,g=this.graph
    return {ready:!!g,graphs:this.builds,voices:g?.voices.size,...g?.stats,...s.drive,view:this.view,
      clock:g?.ctx.currentTime,shoreGain:s.shore.gain,fallsGain:s.waterfall.gain,bellGain:s.bell.gain,
      motor:s.engineGain,pan:s.engine.pan,cutoff:s.cutoff,filter:s.engineCutoff,muted:!this.options.sounds,
      reduced:this.options.reducedSound,levels:this.options.levels,rate:this.ctx?.sampleRate}
  }
  configure(options:Options) {
    this.options=options
    this.graph?.mix(options)
  }
  private ignite() {
    const g=this.graph
    // A pause can span worklet loading. Consume the start request only
    // when both the ride and its graph are ready, once per ride.
    if(!g || !this.playing || !this.ignitionPending) return
    this.ignitionPending=false
    this.next=0
    g.mix(this.options)
    g.sources.port.postMessage({type:'ignite'})
    ease(g.gate.gain,1,g.ctx.currentTime,.018)
    if(this.options.sounds) g.sound('starter',.56)
  }
  private async prepare(ctx:AudioContext) {
    try {
      const url=import.meta.env.DEV?import.meta.env.BASE_URL+'src/audio/processor.ts':processorURL
      await ctx.audioWorklet.addModule(url)
      if(ctx.state==='closed') return
      this.graph=new Graph(ctx,this.scene,this.bench,this.samples)
      this.samples=undefined
      this.builds++
      this.graph.sources.onprocessorerror=()=>this.error('Audio processor stopped')
      this.ignite()
      if(!this.playing) this.quiet()
    } catch(e) {this.error(e)}
  }
  private error(e:unknown) {
    this.failed=true
    console.warn('Game audio unavailable',e)
    this.dispose()
  }
  unlock() {
    if(!this.playing || this.failed || document.hidden || !navigator.userActivation?.isActive) return
    if(!this.ctx) {
      try {
        this.ctx=new AudioContext({latencyHint:'interactive'})
        void this.prepare(this.ctx)
      } catch(e) {this.error(e)}
    }
    if(this.ctx && this.ctx.state!=='running') void this.ctx.resume().catch(e=>this.error(e))
  }
  start() {
    const restart=!!this.graph
    this.scene.reset()
    this.countdown=-1
    this.bell=.9
    this.gull=2
    this.pod=5
    this.thunder=0
    this.graph?.clear(true)
    this.ignitionPending=true
    this.resume()
    if(restart) this.ui('reset')
  }
  resume() {
    clearTimeout(this.timer)
    clearTimeout(this.endTimer)
    this.playing=true
    if(this.ctx && this.ctx.state==='suspended') void this.ctx.resume().catch(e=>this.error(e))
    this.next=0
    const g=this.graph
    if(this.ignitionPending) this.ignite()
    else if(g) ease(g.gate.gain,1,g.ctx.currentTime,.012)
  }
  quiet() {
    this.playing=false
    clearTimeout(this.timer)
    clearTimeout(this.endTimer)
    const g=this.graph
    if(g) ease(g.gate.gain,0,g.ctx.currentTime,.009)
    const suspend=()=>{
      g?.clear()
      if(this.ctx?.state==='running') void this.ctx.suspend().catch(()=>{})
    }
    if(document.hidden) suspend()
    else this.timer=window.setTimeout(suspend,85)
  }
  finish(win:boolean) {
    const g=this.graph
    if(!g) return
    g.sources.port.postMessage({type:'stop'})
    if(this.options.sounds) g.sound('cut',.48,this.scene.engine)
    this.ui(win?'success':'failure')
    this.playing=false
    this.endTimer=window.setTimeout(()=>this.quiet(),840)
  }
  dispose() {
    clearTimeout(this.timer)
    clearTimeout(this.endTimer)
    this.samples=undefined
    this.graph?.dispose()
    if(this.ctx?.state!=='closed') void this.ctx?.close()
  }
  ui(id:'tap'|'count'|'go'|'success'|'failure'|'ping'|'reset'='tap') {
    if(this.playing && this.options.sounds) this.graph?.sound(id,id==='tap'?.21:.37)
  }
  step(game:ModeManager) {
    const id=this.scene.contact.step(game.sim,game.buoys.impact)
    if(id && this.playing && this.options.sounds) {
      const point=id==='gear'?this.scene.engine:this.scene.bow
      this.graph?.sound(id,this.scene.contact.strength*(this.options.reducedSound?.58:1),point)
    }
  }
  update(game:ModeManager,wake:WakeTrail,camera:PerspectiveCamera,view:View) {
    const g=this.graph
    if(!g || !this.playing || g.ctx.currentTime<this.next) return
    this.next=g.ctx.currentTime+.023
    this.view=view
    const s=this.scene,t=game.sim.state.seconds
    s.update(game,wake,camera,view)
    g.update(this.options.reducedSound)
    const count=Math.ceil(game.countdown/BoatConfig.hz)
    if(count!==this.countdown) {
      if(count || this.countdown>0) this.ui(count?'count':'go')
      this.countdown=count
    }
    if(!this.options.sounds) return
    if(t>=this.bell && s.bell.gain>.05) {
      g.sound('bell',.32,s.bell)
      this.bell=t+4+Math.random()*6
    }
    if(t>=this.gull && s.gull.gain>.04 && s.drive.rain<.54) {
      g.sound('gull',.37,s.gull)
      this.gull=t+7+Math.random()*11
    }
    if(t>=this.pod && s.life.gain>.05 && s.drive.rain<.32) {
      g.sound('porpoise',.34,s.life)
      this.pod=t+15+Math.random()*12
    }
    if(t>=this.thunder && s.drive.rain>.65 && t%23>=16 && t%23<17) {
      g.sound('thunder',this.options.reducedSound?.37:1.14,s.thunder)
      this.thunder=t+18
    }
  }
}
