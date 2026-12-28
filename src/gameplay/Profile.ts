import type { Quality } from '../ocean/OceanClipmap'

export type Preference=Quality|'auto'
export const profileName={safe:'Safe',balanced:'Balanced',high:'High'}
export function preference(value:unknown):Preference {
  return value==='safe'||value==='balanced'||value==='high'?value:'auto'
}

// Adapter labels are often redacted. Never infer VRAM from the product name.
export function capabilities(adapter:{api:string,acceleration:string,name:string}) {
  const gl=adapter.api==='WebGL2'
  const locked=gl||adapter.acceleration!=='Hardware'
  const desktop=/nvidia|geforce|radeon (rx|pro)|apple m\d|intel.*arc/i.test(adapter.name)
  const automatic:Quality=!locked && desktop?'balanced':'safe'
  const reason=gl?'WebGL2 is active. Safe reduces water detail and shadows.':
    locked?'Graphics acceleration is unconfirmed. Safe reduces the graphics load.':
    !desktop?'Safe is recommended for this adapter.':''
  return {locked,automatic,reason,resolve:(choice:Preference):Quality=>
    locked?'safe':choice==='auto'?automatic:choice}
}
export type Capabilities=ReturnType<typeof capabilities>
