import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { initPhysics, Simulation } from '../../src/boat/Simulation'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { replay } from '../../src/gameplay/ModeManager'

beforeAll(initPhysics)
const files=process.env.BLUEWATER_REPLAY?[process.env.BLUEWATER_REPLAY]:
  ['trial','trial-2','trial-3','wave'].map(name=>'docs/phase-07/'+name+'.json')
for(const file of files) it('replays the saved inputs and checks every event in '+file,()=>{
  const data=JSON.parse(readFileSync(file,'utf8'))
  const boat=new Simulation(new BreakerFrame(new WaveField(data.sea,data.seed)))
  try {
    const result=replay(boat,data)
    expect(result.events).toEqual(data.events)
    expect(result.result.outcome).toBe(data.result.outcome)
    expect(result.result.score).toBe(data.result.score)
    // Chrome and Node can differ by a few ulps in trig-derived scalars.
    for(const key of ['energy','health','distance'])
      expect(result.result[key]).toBeCloseTo(data.result[key],9)
    for(const key of ['position','rotation'])
      result.result[key].forEach((n,i)=>expect(n).toBeCloseTo(data.result[key][i],9))
    expect(result.inputs).toEqual(data.inputs)
    expect(result.ticks).toBe(data.ticks)
  } finally { boat.dispose() }
},30000)
