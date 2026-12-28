import { Synthesis } from './Synthesis'
import type { Command } from './Mix'

// AudioWorkletGlobalScope is separate from TypeScript's Window lib.
declare const sampleRate:number
declare class AudioWorkletProcessor { readonly port:MessagePort }
declare function registerProcessor(id:string,processor:typeof AudioWorkletProcessor):void

class Watercraft extends AudioWorkletProcessor {
  private readonly synth=new Synthesis(sampleRate)
  constructor() {
    super()
    this.port.onmessage=(e:MessageEvent<Command>)=>this.synth.command(e.data)
  }
  process(_input:Float32Array[][],outputs:Float32Array[][]) {
    this.synth.render(outputs)
    return true
  }
}
registerProcessor('bluewater-sources',Watercraft)

// Only connected by the benchmark. Measure every post-limiter sample,
// including short transients that fall between browser frames.
class Meter extends AudioWorkletProcessor {
  private peak=0
  private sum=0
  private samples=0
  process(input:Float32Array[][],output:Float32Array[][]) {
    const channels=input[0]!
    for(let i=0;i<channels.length;i++) {
      const src=channels[i]!
      output[0]![i]!.set(src)
      for(let j=0;j<src.length;j++) {
        const x=src[j]!
        this.peak=Math.max(this.peak,Math.abs(x))
        this.sum+=x*x
      }
      this.samples+=src.length
    }
    if(this.samples>sampleRate*.2) {
      this.port.postMessage({peak:this.peak,rms:Math.sqrt(this.sum/this.samples)})
      this.peak=this.sum=this.samples=0
    }
    return true
  }
}
registerProcessor('bluewater-meter',Meter)
