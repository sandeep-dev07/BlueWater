import type { Bus } from './Mix'
import { random } from '../world/WorldSeed'

// A hollow plastic knock with a short, noisy slap of water. Generate
// one mono sample and reuse it for every buoy.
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

// One-shot Foley only. All times are seconds. Generate compact, tapered
// mono transients once at 24 kHz, then spatialise at the device rate.
export const effects={
  knock:['ocean',.31],slap:['ocean',.34],landing:['ocean',1.32],dive:['ocean',1.18],
  starter:['engine',.58],cut:['engine',.43],gear:['engine',.19],
  gull:['wildlife',1.58],bell:['wildlife',2.12],porpoise:['wildlife',1.07],
  thunder:['weather',4.38],ping:['ui',.27],count:['ui',.15],go:['ui',.29],
  success:['ui',.62],failure:['ui',.52],tap:['ui',.075],reset:['ui',.16],
} as const satisfies Record<string,[Bus,number]>
export type Effect=keyof typeof effects
export type Bank=Record<Effect,AudioBuffer>
export type Samples=Record<Effect,Float32Array>
const tau=2*Math.PI
const sin=Math.sin,exp=Math.exp

export function fillEffect(name:Effect,data:Float32Array,rate:number) {
  if(name==='knock') return knockSample(data,rate)
  const rand=random(3201+name.length*461)
  let low=0,mid=0,bass=0,phase=0
  for(let i=0;i<data.length;i++) {
    const t=i/rate,x=t*tau,u=i/data.length,n=rand()*2-1
    low+=(n-low)*.085
    mid+=(n-mid)*.49
    bass+=(low-bass)*.014
    let value=0
    switch(name) {
      case 'starter':
        phase+=tau*(53+73*u+13*sin(x*6))/rate
        value=(sin(phase)*.36+low*.8+mid*.23)*(.59+.4*sin(x*11))*sin(Math.PI*u)
          +(.25*sin(x*1890)+mid)*exp(-58*t)
        break
      case 'cut':
        value=(sin(x*(116-70*u))*.32+low+mid*.22)*exp(-6*t)
        break
      case 'gear':
        value=(sin(x*174)*.49+sin(x*530)*.24+mid)*exp(-32*t)
        break
      case 'slap': case 'landing': case 'dive': {
        const short=name==='slap',deep=name==='dive'
        const slam=sin(x*(deep?64:111)+4*(1-exp(-62*t)))*exp(-24*t)
        // Low hull impact first, then the sheets of water fall back.
        const plumes=short?exp(-19*t):(1-exp(-31*t))*exp(-3.35*t)*
          (.93+.17*sin(x*9)+.13*sin(x*14)+.42*exp(-110*(t-.23)**2))
        value=slam*.56+(mid*.38+low*.69)*exp(-41*t)+(bass*1.9+low+mid*.55+n*.14)*plumes
        break
      }
      case 'thunder': {
        // Irregular reflected arrivals, each with a short attack.
        const echo=(s:number)=>s<0?0:(1-exp(-22*s))*exp(-2.1*s)
        const energy=echo(t)+.81*echo(t-.34)+.6*echo(t-.82)+.32*echo(t-1.8)+.19*echo(t-2.49)
        value=(bass*4.1+.34*low+.19*sin(x*46+sin(x*5))+.09*sin(x*(98-7*t)))*energy
        break
      }
      case 'bell':
        value=.45*sin(x*452)*exp(-2.4*t)+.27*sin(x*749)*exp(-3.2*t)+
          .22*sin(x*1242)*exp(-5*t)+.22*sin(x*1981)*exp(-8*t)+mid*exp(-90*t)
        break
      case 'gull': {
        const a=t<.75?t:t-.81
        const k=Math.max(0,Math.min(1,a/.62))
        phase+=tau*((t<.75?860:755)+520*sin(k*3.6)+34*sin(x*19)+75*low)/rate
        value=(.39*sin(phase)+.24*sin(phase*2)+.07*sin(phase*3)+.16*mid)*
          Math.pow(sin(Math.PI*k),1.8)*(t<.75?.9:.6)
        break
      }
      case 'porpoise':
        phase+=tau*(1370+1220*sin(u*5.4)+122*sin(x*11))/rate
        value=(.31*sin(phase)+.072*sin(phase*2))*exp(-84*(u-.38)**2)+
          (low*.94+mid*.39)*Math.max(0,1-Math.abs(u-.68)*4)
        break
      case 'tap': value=(.45*sin(x*1020)+.28*sin(x*1840)+.4*mid)*exp(-75*t);break
      case 'ping': value=.48*sin(x*(790+380*u))*exp(-14*t);break
      case 'count': value=.43*sin(x*634)*exp(-23*t);break
      case 'go': value=.51*sin(x*1012)*exp(-11*t);break
      case 'success': value=(.29*sin(x*(600+480*u))+.17*sin(x*(910+600*u)))*exp(-4.8*t);break
      case 'failure': value=(.47*sin(x*(285-104*u))+.19*sin(x*(302-104*u)))*exp(-5*t);break
      case 'reset': value=(.38*sin(x*(834-421*u))+mid*.13)*exp(-18*t);break
    }
    const fade=Math.min(1,t*410,(data.length-1-i)/(rate*.028))
    data[i]=Math.tanh(value)*fade
  }
}

// Prepare plain samples alongside asset loading. Yield between clips so
// the loading screen can repaint, without unlocking a sound device.
export async function prepareSamples() {
  const data={} as Samples
  for(const id of Object.keys(effects) as Effect[]) {
    data[id]=new Float32Array(Math.round(effects[id][1]*24000))
    fillEffect(id,data[id],24000)
    await new Promise<void>(resolve=>setTimeout(resolve,0))
  }
  return data
}

export function buildBank(ctx:AudioContext,samples:Samples|undefined) {
  const bank={} as Bank
  for(const id of Object.keys(effects) as Effect[]) {
    const clip=ctx.createBuffer(1,Math.round(effects[id][1]*24000),24000)
    if(samples) clip.getChannelData(0).set(samples[id])
    else fillEffect(id,clip.getChannelData(0),clip.sampleRate)
    bank[id]=clip
  }
  return bank
}
