export const buses=['master','engine','ocean','weather','wildlife','ui'] as const
export type Bus=typeof buses[number]
export const labels:Record<Bus,string>={
  master:'Master',engine:'Engine',ocean:'Ocean & wake',weather:'Weather',wildlife:'Wildlife & coast',ui:'Interface',
}
export const levels=()=>({master:84,engine:82,ocean:81,weather:78,wildlife:76,ui:63})
export type Levels=ReturnType<typeof levels>
export function readLevels(value:unknown) {
  const result=levels()
  if(value && typeof value==='object') for(const name of buses) {
    const v=(value as Record<string,unknown>)[name]
    if(typeof v==='number' && Number.isInteger(v) && v>=0 && v<=100) result[name]=v
  }
  return result
}

// Audio-rate controls are smoothed again in the worklet. No PCM travels
// through the message port.
export function feed() {
  return {rpm:760,load:0,drive:0,boost:0,reverse:0,sea:0,roll:0,crest:0,hiss:0,
    bowPan:0,bubbles:0,wakePan:0,wind:0,rain:0,turn:0,dive:0,shore:0,pass:0}
}
export type Feed=ReturnType<typeof feed>
export type Command={type:'drive',values:Feed}|{type:'ignite'|'stop'}
export const channels=[1,2,1,2,1,1,1] // motor, sea, crest, sky, shore, waterfall, passing boat
export const ceiling=.78
export function limiterCurve() {
  const curve=new Float32Array(4097)
  for(let i=0;i<curve.length;i++) {
    const x=i/2048-1,mag=Math.abs(x)
    curve[i]=mag<=.52?x:Math.sign(x)*(.52+.26*Math.tanh((mag-.52)/.26))
  }
  return curve
}
