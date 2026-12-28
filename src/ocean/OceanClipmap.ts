import { BufferGeometry, Float32BufferAttribute, Vector2 } from 'three/webgpu'

export const budgets = {
  safe: { levels: 3, cells: 112, step: .625, scale: 2 / 3, triangles: 100000 },
  balanced: { levels: 4, cells: 160, step: .5, scale: .75, triangles: 210000 },
  high: { levels: 4, cells: 208, step: .375, scale: .9, triangles: 335000 },
} as const
export type Quality = keyof typeof budgets

// The centre is a separate sheet for the local breaker. All bands share
// the same vertex program, including the morph on their common boundary.
function build(first: number, end: number, budget: typeof budgets[Quality]) {
  const positions: number[] = [], lod: number[] = [], indices: number[] = []
  const half = budget.cells / 2
  for (let level = first; level < end; level++) {
    const step = budget.step * 2 ** level
    const last = level === budget.levels - 1
    // Only the far, stretched strip changes. Leave every shared LOD
    // boundary, the crest grid and the 1,650 metre horizon in place.
    const horizonCells=18
    const size = half + (last ? horizonCells : 0)
    const hole = level === 0 ? 0 : half / 2
    const lookup = new Int32Array((size * 2 + 1) ** 2)
    function coord(i: number) {
      // Continue to the fully fogged horizon beyond the last uniform band.
      const t = Math.max(0, Math.abs(i) - half) / horizonCells
      return i * step + Math.sign(i) * (1650 - step * size) * t ** 3
    }
    function vertex(x: number, z: number) {
      const slot = (z + size) * (size * 2 + 1) + x + size
      if (lookup[slot]) return lookup[slot]! - 1
      const index = positions.length / 3
      lookup[slot] = index + 1
      positions.push(coord(x), 0, coord(z))
      // Odd vertices slide onto the previous even sample. The parent and
      // child therefore reference exactly the same set of boundary positions.
      lod.push(last ? 0 : -(x & 1) * step, last ? 0 : -(z & 1) * step, half * step)
      return index
    }
    for (let z = -size; z < size; z++) {
      for (let x = -size; x < size; x++) {
        if (x >= -hole && x < hole && z >= -hole && z < hole) continue
        const a = vertex(x,z), b = vertex(x+1,z), c = vertex(x,z+1), d = vertex(x+1,z+1)
        indices.push(a,c,b, b,c,d)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('lodStep', new Float32BufferAttribute(lod, 3))
  geometry.setIndex(indices)
  return geometry
}

export class OceanClipmap {
  readonly centre: BufferGeometry
  readonly rings: BufferGeometry
  readonly origin = new Vector2()
  readonly snap: number
  readonly triangles: number
  recenters = 0

  constructor(quality: Quality) {
    const budget = budgets[quality]
    this.snap = budget.step * 2 ** (budget.levels - 1)
    this.centre = build(0, 1, budget)
    this.rings = build(1, budget.levels, budget)
    this.triangles = (this.centre.index!.count + this.rings.index!.count) / 3
    if (this.triangles > budget.triangles) throw new Error('Ocean triangle cap exceeded')
  }

  follow(x: number, z: number) {
    const a = this.snap * Math.round(x / this.snap)
    const b = this.snap * Math.round(z / this.snap)
    if (a !== this.origin.x || b !== this.origin.y) this.recenters++
    this.origin.set(a,b)
  }
}
