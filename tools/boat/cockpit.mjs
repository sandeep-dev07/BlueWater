import {add,mul,seq,tau} from './mesh.mjs'

function windshield(root,l) {
  const glass=root.child('Windshield'), frame=root.child('WindscreenFrame')
  const count=[16,10,6][l]
  // Raked wraparound with a central curved pane, quarters and falling returns.
  const path=v=> {
    const front=seq(count+1,j=>{
      const t=j/count*2-1
      return [t*(.944-.056*v),.598+.475*v-.017*t*t,-1.527+.214*t*t+.329*v]
    })
    for (const side of [-1,1]) {
      const tab=(x,y,z)=>side<0?front.unshift([-x,y,z]):front.push([x,y,z])
      tab(1.041-.044*v,.552+.459*v,-1.181+.344*v)
      tab(1.084-.046*v,.536+.369*v,-.822+.366*v)
      tab(1.103-.036*v,.51+.207*v,-.153+.367*v)
      tab(1.101,.494+.049*v,.72+.074*v)
    }
    return front
  }
  const lower=path(0),upper=path(1)
  frame.grid('Ivory',[lower.map(p=>add(p,[0,-.067,0])),lower],[0,0,-1])
  frame.grid('Dash',[lower,lower.map(p=>add(p,[0,-.067,0]))],[0,0,1])
  glass.grid('Smoked',[lower,path(.5),upper],[0,0,-1])
  const k=l===0?9:l===1?6:4
  frame.tube('Gasket',lower,.031,k)
  frame.tube('Chrome',upper,.023,k)
  if(l!==2) frame.tube('Gasket',path(.955),.016,k)
  for(const i of [0,4,lower.length-5,lower.length-1]) {
    frame.tube('Chrome',[lower[i],upper[i]],.017,k)
  }
  if(!l) for (const side of [-1,1]) {
    const pivot=[side*.455,.601,-1.5]
    const wiper=u=>[u,.809,-1.399+.214*(u/.916)**2]
    frame.tube('Rubber',[pivot,wiper(pivot[0]-.136)],.008,6)
    frame.tube('Rubber',seq(6,i=>wiper(pivot[0]-.304+i*.066)),.011,5)
  }
}

function controls(root,l) {
  const helm=root.child('Console')
  for(const side of [-1,1]) {
    const x=side*.612
    helm.loft('Ivory',[
      [x,-.074,-.913,.67,.45,.08],[x,.05,-.902,.69,.476,.09],
      [x,.415,-.829,.773,.627,.115],[x,.547,-.82,.774,.654,.119],
      [x,.596,-.849,.727,.574,.13],
    ])
    helm.loft('Dash',[
      [x,.54,-.771,.77,.627,.087],[x,.575,-.773,.795,.645,.096],
      [x,.741,-.798,.757,.48,.094],[x,.785,-.797,.663,.374,.121],
    ])
    if (l===2) continue
    helm.pad('Gasket',[x,.197,-.605],[.53,.295,.05],.02,.012,2)
    helm.pad('Rubber',[x,.19,-.575],[.44,.22,.019],.008,0,1)
    helm.tube('Chrome',[[x-.19,.346,-.543],[x+.19,.346,-.543]],.015,7)
    if(side<0) {
      helm.tube('Chrome',[[-.863,.526,-.482],[-.837,.568,-.364],[-.384,.568,-.364],[-.36,.526,-.482]],.018,8)
      helm.pad('Screen',[x,.632,-.495],[.49,.101,.044],.02,.01)
      continue
    }
    // Bevelled chartplotter, two recessed analogue dials and switch row.
    const face=(u,v,d=0)=>[x+u,.659+v,-.489-v*.62+d]
    const panel=(m,u,v,w,h,d)=>helm.grid(m,[-1,1].map(j=>[-1,1].map(i=>face(u+i*w/2,v+j*h/2,d))),[0,.6,1])
    panel('Gasket',0,0,.31,.195,.01)
    panel('Screen',0,0,.276,.167,.012)
    if (!l) {
      // Static compass and scale markings in the chartplotter glass.
      panel('Display',-.058,.066,.13,.003,.014)
      for(let i=0;i<8;i++) panel('Display',.043+.011*i,-.056+i*.002,.007,.013+i*.004,.014)
      for(let i=0;i<3;i++) panel('Display',.085,.049-i*.012,.079-i*.017,.002,.014)
      for (const r of [.045,.065]) {
        const ring=seq(25,j=>face(-.053+r*Math.sin(j*tau/24),-.009+.84*r*Math.cos(j*tau/24),.015))
        helm.tube('Display',ring,.001,4,false)
      }
      helm.fan('Ice',[[0,.026],[-.016,-.016],[0,-.008],[.016,-.016]].map(([a,b])=>face(-.053+a,b-.01,.016)),
        face(-.053,-.012,.016),[0,.62,1])
      for(const u of [-.22,.22]) {
        const center=face(u,0,.021)
        const axis=[0,.527,.85]
        helm.hoop('Chrome',center,axis,.067,.006,20)
        helm.tube('Gasket',[add(center,mul(axis,-.019)),center],.063,24)
        for(let j=0;j<21;j++) {
          const a=(j-10)*.218
          helm.tube(j>17?'Port':'Linen',[j%2?.05:.041,.055].map(r=>face(u+Math.sin(a)*r,Math.cos(a)*r*.85,.024)),j%2?.001:.0018,4)
        }
        helm.tube('Port',[face(u,0,.026),face(u-.035,-.024,.026)],.0024,4)
        helm.tube('Chrome',[center,add(center,mul(axis,.008))],.007,8)
      }
      for(let i=0;i<6;i++) helm.pad(i===4?'Port':'Rubber',[.718+i*.033,.504,-.465],[.023,.045,.037],.006,.004,1)
    }
    helm.pad('Dash',[.926,.339,-.222],[.16,.179,.44],.067,.027)
    helm.tube('Chrome',[[.921,.41,-.195],[.92,.614,-.249]],.018,8)
    helm.pad('Rubber',[.922,.62,-.25],[.097,.051,.117],.045,.019)
  }
  const center=[.531,.487,-.195], axis=[0,.423,.906]
  const wheel=root.child('SteeringWheel',center,{axis})
  const at=(a,r)=>add(center,[Math.sin(a)*r,Math.cos(a)*r*axis[2],-Math.cos(a)*r*axis[1]])
  if(l!==2) {
    helm.tube('Gasket',[add(center,mul(axis,-.407)),center],[.087,.047],12)
    wheel.hoop('Rubber',center,axis,.177,.016,l?18:36,l?5:9)
    for(const a of [-1.19,1.19,Math.PI]) {
      wheel.tube('Chrome',[center,at(a,.17)],[.029,.013],l?5:8)
    }
    wheel.tube('Chrome',[add(center,mul(axis,-.041)),add(center,mul(axis,.034))],.058,14)
    wheel.tube('Gasket',[add(center,mul(axis,.033)),add(center,mul(axis,.039))],.043,14)
    if(!l) for(let i=0;i<6;i++) {
      const bolt=at(i*tau/6,.05)
      wheel.tube('Graphite',[add(bolt,mul(axis,.033)),add(bolt,mul(axis,.037))],.0045,6)
    }
  }
}

function chairs(root,l) {
  const seats=root.child('Seats')
  for (const sign of [-1,1]) {
    const x=.531*sign
    if(l!==2) {
      seats.tube('Chrome',[[x,-.072,.363],[x,.011,.363]],[.194,.14],12)
      seats.tube('Chrome',[[x,.01,.363],[x,.231,.363]],.068,10)
    }
    seats.pad('Leather',[x,.266,.335],[.652,.159,.64],.136,.039)
    seats.pad('Linen',[x,.334,.28],[.473,.092,.522],.092,.026)
    seats.loft('Leather',[
      [x,.247,.506,.581,.297,.13],[x,.454,.531,.681,.282,.13],
      [x,.691,.614,.622,.178,.088],[x,.866,.665,.533,.138,.067],
      [x,.919,.668,.411,.105,.045],
    ])
    if (l===2) continue
    seats.loft('Linen',[
      [x,.374,.391,.368,.144,.067],[x,.632,.495,.444,.153,.066],
      [x,.764,.565,.409,.142,.064],[x,.789,.581,.364,.098,.045],
    ])
    seats.pad('Linen',[x,.855,.616],[.37,.113,.137],.058,.031)
    for(const side of [-1,1]) {
      seats.loft('Leather',[
        [x+side*.253,.317,.342,.139,.513,.061],[x+side*.277,.437,.374,.125,.478,.056],
        [x+side*.264,.534,.477,.114,.272,.05],[x+side*.231,.766,.598,.101,.126,.044],
      ],l?1:3)
      if(!l) {
        seats.tube('Piping',[[x+side*.256,.414,.138],[x+side*.28,.452,.17],
          [x+side*.276,.496,.316],[x+side*.24,.724,.535],[x+side*.207,.793,.587]],.007,5)
      }
    }
    if(!l) {
      for (let i=-2;i<=2;i++) {
        seats.tube('Stitch',[[x+i*.059,.38,.079],[x+i*.059,.38,.319]],.0026,4)
        seats.tube('Stitch',[[x+i*.058,.409,.328],[x+i*.058,.615,.411],[x+i*.058,.738,.476]],.0026,4)
      }
      seats.loft('Dash',[[x,.442,.675,.358,.037,.016],[x,.549,.701,.45,.04,.018],
        [x,.684,.701,.477,.044,.02],[x,.717,.698,.406,.038,.018]],2)
      seats.tube('Chrome',[[x-.184,.644,.713],[x-.159,.645,.776],[x+.159,.645,.776],[x+.184,.644,.713]],.012,7)
      seats.tube('Piping',[[x-.188,.859,.724],[x-.131,.892,.732],[x+.131,.892,.732],[x+.188,.859,.724]],.006,5)
    }
  }
  const aft=root.child('AftLounge')
  aft.pad('Ivory',[0,.061,1.951],[2.029,.294,.79],.077,.017)
  aft.pad('Leather',[0,.239,1.957],[2.025,.147,.793],.102,.043)
  aft.loft('Leather',[
    [0,.23,2.212,2.001,.234,.091],[0,.537,2.277,2.025,.216,.084],
    [0,.629,2.301,1.961,.158,.07],[0,.657,2.29,1.904,.096,.046],
  ])
  for (const x of [-.597,0,.597]) {
    aft.pad('Linen',[x,.296,1.877],[.567,.103,.571],.071,.023)
    aft.loft('Linen',[[x,.331,2.091,.561,.139,.048],[x,.531,2.149,.558,.162,.049],
      [x,.597,2.175,.533,.111,.044],[x,.615,2.191,.49,.084,.035]])
    if (!l) for(const dx of [-.15,-.075,0,.075,.15]) {
      aft.tube('Stitch',[[x+dx,.348,1.656],[x+dx,.348,1.987]],.0026,4)
    }
  }
  if(!l) for (const side of [-1,1]) {
    for(const z of [.126,1.449]) {
      const p=[side*1.106,.495,z]
      aft.hoop('Chrome',p,[0,1,0],.048,.006,16,5)
      aft.tube('Gasket',[add(p,[0,-.02,0]),p],.044,16)
    }
    const p=[side*.983,.164,1.219]
    aft.tube('Chrome',[p,add(p,[-side*.021,0,0])],.128,18)
    aft.tube('Rubber',[p,add(p,[-side*.028,0,0])],.106,18)
    for(let j=-3;j<=3;j++) {
      const r=Math.sqrt(.009-(j*.024)**2)
      aft.tube('Chrome',[-r,r].map(d=>add(p,[-side*.031,j*.024,d])),.0045,4)
    }
  }
}
export function buildCockpit(root,l) {
  windshield(root,l)
  controls(root,l)
  chairs(root,l)
}
