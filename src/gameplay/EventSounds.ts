// A hollow plastic knock with a short, noisy slap of water. Generate
// one mono sample at the device rate and reuse it for every buoy.
export function knockSample(data:Float32Array,rate:number) {
  let seed=767,low=0
  for(let i=0;i<data.length;i++) {
    const t=i/rate
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    const noise=seed/2147483648-1
    low+=Math.min(1,7000/rate)*(noise-low)
    const thud=.62*Math.exp(-21*t)*Math.sin(2*Math.PI*(98*t+.95*(1-Math.exp(-70*t))))
    const shell=.23*Math.exp(-32*t)*Math.sin(2*Math.PI*294*t)
    const splash=.54*low*Math.exp(-13*t)+.34*noise*Math.exp(-120*t)
    const fade=Math.min(1,t*1250,(data.length-i-1)/(rate*.03))
    data[i]=fade*Math.tanh(thud+shell+splash)
  }
}

export class EventSounds {
  private context?:AudioContext
  private knock?:AudioBuffer
  private source:AudioScheduledSourceNode|null=null
  get active() { return this.source!==null }
  get state() { return this.context?.state??'off' }

  unlock(enabled:boolean) {
    if(!enabled || !window.AudioContext) return
    const context=this.context??=new AudioContext()
    if(context.state!=='running') void context.resume()
    if(!this.knock) {
      this.knock=context.createBuffer(1,Math.round(context.sampleRate*.31),context.sampleRate)
      knockSample(this.knock.getChannelData(0),context.sampleRate)
    }
  }

  quiet() {
    this.source?.stop()
    this.source=null
    if(this.context?.state==='running') void this.context.suspend()
  }

  private start(node:AudioScheduledSourceNode,amp:GainNode) {
    this.source?.stop()
    this.source=node
    node.connect(amp).connect(amp.context.destination)
    node.onended=()=>{
      node.disconnect()
      amp.disconnect()
      if(this.source===node) this.source=null
    }
    node.start()
  }

  hit(strength:number) {
    const ctx=this.context
    if(!ctx || ctx.state!=='running' || !this.knock) return
    const source=ctx.createBufferSource(),amp=ctx.createGain()
    const force=Math.min(1,Math.sqrt(strength/14))
    source.buffer=this.knock
    source.playbackRate.value=1.14-.23*force
    amp.gain.value=.17+.59*force
    this.start(source,amp)
  }

  play() {
    const ctx=this.context
    if(!ctx || ctx.state!=='running') return
    const osc=ctx.createOscillator()
    const amp=ctx.createGain()
    const t=ctx.currentTime
    osc.frequency.setValueAtTime(790,t)
    osc.frequency.exponentialRampToValueAtTime(1160,t+.09)
    amp.gain.setValueAtTime(0,t)
    amp.gain.linearRampToValueAtTime(.056,t+.008)
    amp.gain.exponentialRampToValueAtTime(.0001,t+.22)
    this.start(osc,amp)
    osc.stop(t+.23)
  }
}
