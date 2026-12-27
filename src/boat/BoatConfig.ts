// SI throughout. The S76 GLB has +Y up, -Z forward, +X starboard.
// Station weights are fractions of the static displaced volume per pair.
export const BoatConfig = {
  hz:120, catchUp:8,
  mass:1650, gravity:9.81, density:1025,
  restHeight:.29, // COM height above the loaded waterline (m)
  inertia:{x:5400,y:6400,z:1420}, // kg m² about the loaded centre
  thrust:10100, reverse:4200, boost:1.24, // N, N, multiplier
  heaveDamping:12, maxPressure:135, maxSlam:3.4, // /s, N/kg, N s/kg
  stations:[
    // half spacing, contact height, longitudinal offset (m), weight
    [.37,-.47,-2.82,.14],
    [.61,-.55,-1.47,.20],
    [.69,-.56,-.12,.24],
    [.69,-.555,1.18,.23],
    [.64,-.54,2.33,.19],
  ],
} as const
const c=BoatConfig
export const stepSeconds=1/c.hz
export const contacts=c.stations.flatMap(([x,y,z,w])=>[-1,1].map(side=>({
  x:side*x,y,z,share:w/2, area:c.mass*w/(2*c.density*(-c.restHeight-y)),
})))

export interface Controls {
  gas:boolean
  brake:boolean
  steer:number // +1 right
  boost:boolean
  brace:boolean
}
export const idle: Controls = {gas:false,brake:false,steer:0,boost:false,brace:false}

export const limit = (v:number,cap:number)=>Math.max(-cap,Math.min(v,cap))
export const saturate = (v:number)=>Math.max(0,Math.min(1,v))

// Pressure in newtons. Entry damping is one-sided at the free surface.
// Point area is chosen so summed displacement balances weight at rest.
export function pressure(depth:number, area:number, share:number, normalSpeed:number,
  forward:number, trim:number, z:number, brace:boolean) {
  const wet=saturate(depth/.105)
  const volume=Math.min(c.mass*share*2.85/c.density,Math.max(0,depth)*area)
  const hydrostatic=c.density*c.gravity*volume
  const lift=7.1*saturate(Math.max(0,forward)**2/380)*(1-z*(.075+trim*.045))
  const damping=-normalSpeed*(c.heaveDamping+Math.min(10,Math.max(0,-normalSpeed-3)))*(brace?1.24:1)
  return Math.min(c.maxPressure*c.mass*share,Math.max(0,hydrostatic+wet*c.mass*share*(lift+damping)))
}

export function drag(speed:number,sideways:boolean,braking:boolean) {
  if (sideways) return -limit(speed*(3.35+.55*Math.abs(speed)),22)
  return -limit(speed*(.093+.0088*Math.abs(speed)+(braking?1.32:0)),braking?11:9)
}
