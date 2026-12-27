import {add,seq,tau} from './mesh.mjs'

export function buildStern(root,l) {
  const swim=root.child('SwimPlatforms')
  const tabs=root.child('TrimTabs')
  const far=l===2
  for(const side of [-1,1]) {
    const x=side*.771
    swim.loft('Ivory',[
      [x,.029,2.827,.567,.533,.113],[x,.133,2.857,.679,.649,.122],
      [x,.219,2.857,.691,.655,.129],[x,.248,2.856,.651,.612,.115],
    ])
    swim.pad('Teak',[x,.254,2.875],[.591,.026,.512],.096,.009)
    if(!l) {
      for(let i=-2;i<=2;i++) swim.pad('Seam',[x+i*.095,.268,2.874],[.005,.003,.46],.001,0,1)
      swim.tube('Chrome',[[x-.169,.454,2.544],[x-.151,.553,2.536],[x+.151,.553,2.536],[x+.169,.454,2.544]],.018,8)
      if(side===-1) {
        for(const dx of [-.143,.143]) swim.tube('Chrome',[[x+dx,.26,3.049],[x+dx,.283,3.21],[x+dx,.241,3.26],[x+dx,-.049,3.26]],.018,8)
        for(const y of [.183,.025]) swim.pad('Rubber',[x,y,3.251],[.317,.031,.067],.02,.007,2)
      }
    }
    const tab=tabs.child(side===1?'TabStarboard':'TabPort',[x,-.509,2.645],{axis:[1,0,0]})
    const plate=[-.191,.191].map(d=>[2.635,2.911].map(z=>[x+d,-.51+side*d*.419-(z-2.635)*.14,z]))
    tab.grid('Chrome',plate,[0,1,0])
    tab.grid('Chrome',plate.map(row=>row.map(p=>add(p,[0,-.009,0]))),[0,-1,0])
    tab.tube('Chrome',plate.map(row=>row[1]),.007,5)
    if(!far) {
      tab.tube('Chrome',[[x,-.213,2.655],[x,-.536,2.821]],.022,7)
      tab.tube('Gasket',[[x,-.213,2.655],[x,-.423,2.765]],.04,7)
    }
  }
  const bracket=root.child('TransomBracket')
  bracket.pad('Rubber',[0,.153,2.688],[.614,.638,.131],.042,.015)
  for (const x of [-.185,.185]) {
    bracket.pad('Graphite',[x,.136,2.758],[.128,.555,.225],.037,.014)
    bracket.tube('Chrome',[[x,-.091,2.71],[x,.205,2.944]],.038,7)
  }
  if(!far) {
    const hose=[[-.423,.282,2.636],[-.409,.369,2.861],[-.346,.372,3.033],[-.186,.265,3.061]]
    bracket.tube('Rubber',hose,.046,9)
    bracket.tube('Gasket',hose.map(p=>add(p,[.031,.059,0])),.017,7)
  }
  // A steerable outboard. The yaw joint carries the entire drive and skeg.
  const motor=root.child('Motor',[0,.239,2.783],{axis:[1,0,0],motion:'trim'})
  const steer=motor.child('Rudder',[0,.159,2.879],{axis:[0,1,0],motion:'steer'})
  const cap=steer.child('Cowling')
  cap.loft('Graphite',[
    [0,.122,3.028,.394,.386,.135],[0,.254,3.053,.491,.508,.156],
    [0,.332,3.057,.572,.642,.172],[0,.547,3.084,.602,.703,.184],
    [0,.816,3.122,.591,.681,.174],[0,.989,3.096,.547,.61,.169],
    [0,1.096,3.033,.476,.476,.15],[0,1.144,3.008,.342,.274,.1],
  ],[6,3,1][l])
  cap.loft('Rubber',[[0,.34,3.057,.578,.657,.176],[0,.374,3.061,.588,.673,.175]],undefined,false)
  cap.loft('Lagoon',[[0,.805,3.122,.601,.694,.174],[0,.836,3.12,.599,.691,.174]],[6,3,1][l],false)
  cap.pad('Rubber',[0,.677,3.453],[.32,.195,.037],.018,.008,2)
  if(!far) {
    for (let i=0;i<(l?3:6);i++) cap.pad('Graphite',[0,.6+i*(l?.061:.029),3.472],[.293,.015,.03],.007,.003,1)
    for(const s of [-1,1]) {
      const p=[s*.297,.77,3.163]
      for(let i=0;i<3;i++) cap.tube(i===0?'Ice':'Chrome',[
        add(p,[0,-i*.041,.092]),add(p,[s*.004,-i*.041-.068,-.015]),
        add(p,[s*.003,-i*.041-.12,-.196])],.009,5)
    }
    cap.pad('Chrome',[0,.927,3.436],[.176,.042,.016],.007,.004,1)
    for(const x of [-.11,0,.11])cap.pad('Gasket',[x,1.101,3.173],[.067,.039,.159],.03,.006,2)
  }
  const leg=steer.child('LowerUnit')
  leg.loft('Graphite',[
    [0,-.887,3.141,.038,.189,.018],[0,-.701,3.055,.077,.45,.038],
    [0,-.446,3.037,.107,.427,.052],[0,-.267,3.036,.196,.456,.082],
    [0,-.068,3.044,.236,.475,.097],[0,.153,3.034,.38,.433,.113],
  ])
  leg.pad('Graphite',[0,-.45,3.128],[.394,.035,.628],.104,.008)
  leg.tube('Graphite',[[0,-.701,2.781],[0,-.701,2.924],[0,-.701,3.215]],[.011,.083,.081],far?6:12)
  if(!far) {
    leg.tube('Chrome',[[0,-.701,3.193],[0,-.701,3.358]],.03,10)
    leg.pad('Rubber',[0,-.276,3.046],[.283,.032,.552],.069,.011)
  }
  const center=[0,-.701,3.289]
  const prop=steer.child('Propeller',center,{axis:[0,0,1],motion:'spin'})
  prop.tube('Chrome',[[0,-.701,3.216],[0,-.701,3.361],[0,-.701,3.409]],[.071,.065,.025],far?6:14)
  for(let i=0;i<3;i++) {
    const blade=seq([9,5,3][l],j=>{
      const t=j/[8,4,2][l]
      const r=.046+t*.158, a=tau*i/3+t*.88
      return seq(far?2:5,k=>{
        const u=k/(far?1:4)*2-1
        const theta=a+u*(.33+.18*Math.sin(t*Math.PI)-.24*t**5)
        return add(center,[r*Math.cos(theta),r*Math.sin(theta),u*.043+.016*t-.017*u*u])
      })
    })
    const back=blade.map(r=>r.map(p=>add(p,[0,0,.004])))
    prop.grid('Chrome',blade)
    prop.grid('Chrome',back,true)
    const outline=face=>[...face.map(r=>r[0]),...face.at(-1).slice(1,-1),...face.map(r=>r.at(-1)).reverse(),...face[0].slice(1,-1).reverse()]
    prop.grid('Chrome',[outline(blade),outline(back)],true,true)
  }
}
