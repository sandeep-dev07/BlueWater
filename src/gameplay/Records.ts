import { levels,readLevels } from '../audio/Mix'
import { preference } from './Profile'
import { BoatConfig } from '../boat/BoatConfig'
import { courseCount, trialSeconds, type Voyage } from './Voyage'

export const saveKey='bluewater.rides'
export function defaults(reduced=false) {
  return {version:1,reduced,reduceFlash:reduced,speed:100,sounds:true,reducedSound:false,levels:levels(),
    quality:preference('auto'),sea:'big' as 'big'|'swell'|'calm'|'storm',debug:false,tutorial:true,wave:0,trial:0,nextCourse:0}
}
export type Records=ReturnType<typeof defaults>
const valid=(x:number,low:number,high=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=low&&x<=high

// An older, unversioned Phase 06 preference can be migrated once. Reject
// partial, out-of-range or newer records as a unit rather than trusting fields.
export function load(raw:string|null,reduced:boolean,legacy:string|null=null):Records {
  const base=defaults(reduced)
  try {
    const v=raw===null?{...base,reduceFlash:undefined,...JSON.parse(legacy??'{}'),version:1,wave:0,trial:0}:JSON.parse(raw)
    if(v.version===1 && typeof v.reduced==='boolean' && typeof v.sounds==='boolean' &&
        valid(v.speed,25,200) && v.speed%5===0 && valid(v.wave,0) && valid(v.trial,0,trialSeconds*BoatConfig.hz))
      return {version:1,reduced:v.reduced,reduceFlash:typeof v.reduceFlash==='boolean'?v.reduceFlash:v.reduced||reduced,
        speed:v.speed,sounds:v.sounds,reducedSound:v.reducedSound===true,levels:readLevels(v.levels),wave:v.wave,trial:v.trial,
        quality:preference(v.quality),sea:v.sea==='calm'||v.sea==='swell'||v.sea==='storm'?v.sea:'big',
        debug:v.debug===true,tutorial:v.tutorial!==false,
        nextCourse:valid(v.nextCourse,0,courseCount-1)?v.nextCourse:0}
  } catch { /* Start with defaults. */ }
  return base
}

export function readRecords(reduced:boolean) {
  try { return load(localStorage.getItem(saveKey),reduced,localStorage.getItem('bluewater.view')) }
  catch { return defaults(reduced) }
}
export function persist(v:Records) {
  try { localStorage.setItem(saveKey,JSON.stringify(v)); return true }
  catch { return false }
}
export function updateBest(v:Records,run:Voyage) {
  if(run.outcome==='survived' && run.score>v.wave) { v.wave=run.score; return true }
  const time=run.splits.at(-1)
  if(run.outcome==='finished' && time && (!v.trial || time<v.trial)) { v.trial=time; return true }
  return false
}
