import {writeFileSync,readFileSync} from 'node:fs'
import {Builder,joint} from './mesh.mjs'
import {buildHull,bow,stern,beam} from './hull.mjs'
import {buildCockpit} from './cockpit.mjs'
import {buildStern} from './stern.mjs'
import {pack} from './glb.mjs'
import {bake} from './occlusion.mjs'

// sRGB paint swatches, metallic fraction, perceptual roughness, opacity, emission.
const finishes={
  Ivory:[0xd6e3e8,.06,.26], Frost:[0xf4f6f2,.03,.204], Keel:[0x496072,.29,.32],
  Deep:[0x052035,.23,.19], Blue:[0x0b3450,.32,.21], Lagoon:[0x00adba,.33,.21],
  Ice:[0x81e3df,.35,.25], Copper:[0xce743a,.63,.24],
  Chrome:[0xe6edf1,.93,.16], Graphite:[0x273341,.51,.226],
  Rubber:[0x20272e,.01,.65], Gasket:[0x0e1723,.09,.45], Shadow:[0x384454,.08,.52],
  Smoked:[0x286179,.25,.107,.47], Screen:[0x0c2738,.4,.127],
  Dash:[0x1e3546,.11,.39], Display:[0x47dfed,.02,.28,1,.48],
  Leather:[0xad5629,.02,.448], Linen:[0xffdbad,0,.528], Piping:[0xffefcc,.02,.41],
  Stitch:[0xd39869,.02,.6], Teak:[0xb77b4c,.01,.5], Seam:[0x563526,0,.61],
  Port:[0xff2821,.12,.24,1,.84], Starboard:[0x10ec95,.12,.24,1,.79],
}
function generate(level) {
  const root=new Builder(joint('S76',[0,0,0],{
    metres:true, forward:[0,0,-1], up:[0,1,0], centerOfMass:[0,0,0], waterline:-.29,
    bow, stern, beam, detail:level,
  }),level)
  buildHull(root,level)
  buildCockpit(root,level)
  buildStern(root,level)
  for(const side of [-1,1]) {
    const suffix=side>0?'Starboard':'Port'
    root.child('BowSpray'+suffix,[side*.925,-.132,-2.55],{direction:[side*.8,.48,.36]})
    root.child('SternWake'+suffix,[side*.834,-.29,stern],{direction:[side*.28,0,.96]})
  }
  root.child('HelmCamera',[.531,1.083,.419],{direction:[0,0,-1]})
  if (level<2) bake(root.root)
  return root.root
}
const file=new URL('../../assets/boat/S76.glb',import.meta.url)
const {bytes,stats}=pack([0,1,2].map(generate),finishes)
console.table(stats)
console.log(bytes.length,'bytes')
if(process.argv.includes('--check')) {
  if(!bytes.equals(readFileSync(file))) throw Error('S76.glb needs rebuilding')
  console.log('Byte-identical rebuild')
} else writeFileSync(file,bytes)
