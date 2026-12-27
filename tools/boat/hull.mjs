import {seq,add} from './mesh.mjs'

export const bow=-4.46, stern=2.64, beam=2.48
const mix=(a,b,t)=>a+(b-a)*t
const sAt=z=>(z-bow)/(stern-bow)
const deck=s=>.48+.28*(1-s)**3
const width=s=>1.24*(1-(1-s)**6.1)-.125*s**5
const rim=(side,z,dy=0,inset=0)=>[side*(width(sAt(z))-inset),deck(sAt(z))+dy,z]
const start=-1.13, end=2.32

// A small, raised S76 model designation laid out on the curved topsides.
function badge(hull,side) {
  const glyphs=[
    [[1,1],[.22,1],[0,.82],[0,.65],[.17,.51],[.82,.51],[1,.38],[1,.16],[.83,0],[0,0]],
    [[0,1],[1,1],[.33,0]],
    [[.91,1],[.28,1],[0,.72],[0,.15],[.17,0],[.82,0],[1,.14],[1,.37],[.83,.52],[0,.52]],
  ]
  glyphs.forEach((path,j)=>{
    const line=path.map(([u,v])=>{
      const z=-1.52-side*((j-1)*.158+(u-.5)*.118+v*.031)
      return [side*(width(sAt(z))+.008),.167+v*.127,z]
    })
    hull.tube('Ice',line,.009,6)
  })
}

// Loft from stem to transom. The keel runs aft of the raked bow.
// Each entry in the section is a boundary between two longitudinal strakes.
function section(s,side) {
  const z=mix(bow,stern,s), y=deck(s), w=width(s)
  const entry=Math.exp(-s*10.75)
  const keel=-.83+1.39*entry+.035*s**4
  const chine=keel+(.46+.12*(1-s))*(1-entry)
  const p=(x,h,rake=0)=>[side*x*w,h,z+rake*entry]
  const v=(x,bump=0)=>p(x,mix(keel,chine,x/.938)+bump*w,.63-.32*x/.938)
  const f=(x,t)=>p(x,mix(chine,y,t),.31*(1-t))
  return [p(0,keel,.63),v(.04,-.003),v(.36),v(.42,-.019),v(.421,.002),
    v(.654),v(.71,-.019),v(.712,.001),v(.891),p(.938,chine-.014*w,.31),
    f(.94,0), f(.952,.065), f(.983,.26+.18*(1-s)**2),
    f(.986,.29+.18*(1-s)**2), f(.999,.42+.18*(1-s)**2), f(1,.45+.18*(1-s)**2),
    f(1,.78), f(.997,.828), f(1.003,.86), f(1.009,.885), f(1.008,.92), f(.998,.935),
    f(.996,.975), f(.976,1)]
}
const bands=['Keel','Ivory','Ivory','Keel','Ivory','Ivory','Keel','Ivory','Ivory','Frost',
  'Deep','Deep','Copper','Lagoon','Ice','Blue','Frost','Ivory','Rubber','Chrome','Rubber','Ivory','Frost']
export function buildHull(root,l) {
  const hull=root.child('Hull'), top=root.child('Deck'), rail=root.child('BowRail')
  const n=[22,14,7][l], m=[14,9,4][l]
  const deckZ=[...seq(n,i=>mix(bow,start,i/n)),...seq(m,i=>mix(start,end,i/m)),end,stern]
  const full=l===0, far=l===2
  const keys=far?[0,9,11,13,15,17,19,21,23]:full?seq(24,i=>i):[0,1,5,8,9,10,11,12,13,14,15,16,17,18,19,21,23]
  for (const side of [-1,1]) {
    const sections=deckZ.map(z=>section(sAt(z),side))
    const rows=sections.map(row=>keys.map(k=>row[k]))
    for(let j=0;j<keys.length-1;j++) {
      const mat=far?['Ivory','Keel','Deep','Lagoon','Blue','Ivory','Rubber','Frost'][j]:bands[keys[j]]
      // Order is known from the loft. The tangents change sign at lifting
      // strakes and the tip, so a normal test at the first station is unsafe.
      hull.grid(mat,rows.map(r=>[r[j],r[j+1]]),side<0)
    }
    // Port and starboard coincide at the stem.
    hull.fan('Ivory',[...rows.at(-1),[0,deck(1),stern]],[0,.081,stern],[0,0,1])
    const edge=i=>rows[i].at(-1)
    const inner=z=>[side*1.018,deck(sAt(z)),z]
    const fore=seq(n+1,i=>{
      const [x,y,z]=edge(i)
      const crown=(1-(i/n)**6)*Math.min(1,i/n*9)
      return [[0,y+.048*crown,z],[x*.8,y+.019*crown,z],edge(i)]
    })
    top.grid('Frost',fore,side>0)
    top.grid('Frost',seq(m+1,j=>[inner(deckZ[n+j]),edge(n+j)]),[0,1,0])
    top.grid('Frost',[end,stern].map((z,i)=>[[0,deck(sAt(z)),z],edge(n+m+i)]),[0,1,0])
    top.grid('Ivory',seq(m+1,i=>{
      const p=inner(deckZ[n+i])
      return [p,[p[0],-.105,p[2]]]
    }),[-side,0,0])
    // Tapered recessed side pockets with a padded coaming.
    if(!far) {
      top.pad('Shadow',[side*1.003,.143,.56],[.044,.255,2.62],.02,.008,2)
      top.pad('Leather',[side*.986,.374,.55],[.096,.16,2.87],.04,.021,2)
      top.tube('Piping',[[side*.939,.34,-.83],[side*.939,.338,1.93]],.009,5)
      top.tube('Chrome',[[side,.18,.1],[side*.936,.18,.19],[side*.936,.18,.62],[side,.18,.71]],.015,7)
    }
    // Continuous curved pulpit ending at a low stanchion on each gunwale.
    const path=seq(far?7:full?24:13,i=>{
      const t=i/(far?6:full?23:12)
      const z=-4.035+3.245*t
      return rim(side,z,.19-.07*t,.105)
    })
    const foot=rim(side,-.51,.015,.105)
    rail.tube('Chrome',[[0,deck(sAt(-4.06))+.19,-4.06],...path,foot],.016,far?4:8,false)
    for(const z of [-4.035,-3.16,-1.96]) {
      const p=rim(side,z,.008,.105)
      rail.tube('Chrome',[p,add(p,[0,.18-.07*(z+4.035)/3.245,0])],.012,6)
      if(full) rail.pad('Chrome',p,[.06,.016,.092],.028,0,2)
    }
    if (!far) for (const z of [-3.54,-.18,2.09]) {
      const p=rim(side,z,.02,.081)
      const pin=d=>add(p,[0,.038,d])
      rail.pad('Gasket',p,[.049,.012,.168],.02,0,2)
      rail.tube('Chrome',[pin(-.11),pin(.11)],.014,7)
      for(const d of [-.052,.052]) rail.tube('Chrome',[add(p,[0,0,d]),pin(d)],.015,6)
    }
    const lamp=rim(side,-2.89,.03,.088)
    rail.pad('Chrome',lamp,[.086,.044,.155],.04,.008,2)
    rail.pad(side>0?'Starboard':'Port',add(lamp,[side*.025,.022,0]),[.065,.042,.105],.028,.006,2)
    if(full) {
      badge(hull,side)
      // Flush stainless scuppers and engine air intakes on the top strake.
      for(let j=0;j<6;j++) {
        const z=1.46+j*.086
        const p=rim(side,z,-.172,.006)
        hull.tube('Gasket',[add(p,[0,-.068,-.048]),add(p,[0,.003,.018])],.019,6)
      }
      for(const z of [.47,2.21]) hull.tube('Chrome',[rim(side,z,-.356,.032),rim(side,z,-.356,.004)],.032,10)
    }
  }
  for (const z of [start,end]) {
    const y=deck(sAt(z))
    top.grid('Ivory',[-1,1].map(s=>[[s*1.018,y,z],[s*1.018,-.11,z]]),[0,0,z===start?1:-1])
  }
  const floor=full?28:far?1:10
  top.grid('Teak',seq(floor+1,j=>seq(floor+1,i=>[-1.02+i*2.04/floor,-.08,start+j*(end-start)/floor])),[0,1,0])
  if(full) for(let i=-8;i<=8;i++) {
    top.pad('Seam',[.116*i,-.079,.594],[.006,.002,3.43],.001,0,1)
  }
  // Crown-fitted, two-tone foredeck sun lounge with an inset escape hatch.
  const lounge=root.child('SunDeck')
  const cover=(x,z,dy)=>{
    const s=sAt(z), t=(z-bow)/(start-bow)
    return [x*width(s)*.715,deck(s)+.052*(1-t**6)+dy,z]
  }
  for (const side of [-1,1]) {
    const surface=seq(far?4:14,i=>{
      const z=mix(-2.97,-1.609,i/(far?3:13))
      return [[.014,.006],[.032,.057],[.095,.075],[.88,.075],[.96,.059],[1,.006]]
        .map(([x,h])=>cover(side*x,z,h))
    })
    lounge.grid('Linen',surface,[0,1,0])
    for (const row of [surface[0],surface.at(-1)]) {
      lounge.grid('Leather',[row,row.map(p=>add(p,[0,-.086,0]))],[0,0,row===surface[0]?-1:1])
    }
    if(!far) {
      lounge.tube('Piping',surface.map(r=>r[3]),.008,5)
      for (const z of [-2.715,-2.428,-2.141,-1.854]) {
        lounge.tube('Stitch',[cover(side*.096,z,.075),cover(side*.88,z,.075)],.003,4)
      }
    }
  }
  const hatch=cover(0,-3.415,0)
  lounge.pad('Chrome',hatch,[.72,.085,.51],.1,.016)
  lounge.pad('Gasket',add(hatch,[0,.04,0]),[.68,.032,.47],.085,.008)
  lounge.pad('Screen',add(hatch,[0,.059,0]),[.605,.012,.405],.07,0)
  lounge.pad('Chrome',[0,.776,-4.164],[.193,.049,.235],.052,.009,2)
}
