import {
  BufferGeometry,
  Float32BufferAttribute,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
export type Point = [number, number, number]
export type Part =
  | 'body'
  | 'eyes'
  | 'hand'
  | 'accent'
  | 'mouth'
  | 'tongue'
  | 'brows'
  | 'pupils'
  | 'left'
  | 'book'
export type Batch = { positions: number[]; indices: number[] }
const sphere = new SphereGeometry(1, 32, 20)

// Batch by joint so a whole expression can animate without rebuilding meshes.
export function sculpt() {
  const batches: Record<Part, Batch> = {
    body: { positions: [], indices: [] },
    eyes: { positions: [], indices: [] },
    hand: { positions: [], indices: [] },
    accent: { positions: [], indices: [] },
    mouth: { positions: [], indices: [] },
    tongue: { positions: [], indices: [] },
    brows: { positions: [], indices: [] },
    pupils: { positions: [], indices: [] },
    left: { positions: [], indices: [] },
    book: { positions: [], indices: [] },
  }
  let group: Part = 'body'
  function part(name: Part) {
    group = name
  }
  function bake(g: BufferGeometry, color: number) {
    const { positions, indices } = batches[group]
    const start = positions.length / 9
    const pos = g.getAttribute('position'),
      normal = g.getAttribute('normal')
    const r = (color >> 16) / 255,
      b = (color & 255) / 255,
      green = ((color >> 8) & 255) / 255
    for (let i = 0; i < pos.count; i++)
      positions.push(
        pos.getX(i),
        pos.getY(i),
        pos.getZ(i),
        normal.getX(i),
        normal.getY(i),
        normal.getZ(i),
        r,
        green,
        b,
      )
    if (g.index) for (let j = 0; j < g.index.count; j++) indices.push(start + g.index.getX(j))
    else for (let j = 0; j < pos.count; j++) indices.push(start + j)
  }
  function ball(color: number, at: Point, radii: Point, rot = 0) {
    const g = sphere
      .clone()
      .scale(...radii)
      .rotateZ(rot)
      .translate(...at)
    bake(g, color)
  }
  function surface(
    color: number,
    cols: number,
    rows: number,
    map: (u: number, v: number) => Point,
    loop = false,
  ) {
    const g = new BufferGeometry()
    const pos: number[] = [],
      idx: number[] = []
    const stride = loop ? cols : cols + 1
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i < stride; i++) {
        const a = j * stride + i,
          b = j * stride + ((i + 1) % stride)
        pos.push(...map(i / cols, j / rows))
        if (i < cols && j < rows) idx.push(a, b, a + stride, b, b + stride, a + stride)
      }
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    bake(g, color)
  }
  function body(color: number, points: Point[], depth: number) {
    const spline = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
    const rows = spline.getPoints(84)
    surface(
      color,
      72,
      84,
      (u, v) => {
        const { x, y, z: r } = rows[Math.round(v * 84)]
        const a = 2 * Math.PI * u
        return [x + Math.sin(a) * r, y, Math.cos(a) * r * depth]
      },
      true,
    )
    return (x: number, y: number) => {
      const i = rows.findIndex((p) => p.y >= y)
      if (i <= 0) return 0
      const p = rows[i - 1].clone().lerp(rows[i], (y - rows[i - 1].y) / (rows[i].y - rows[i - 1].y))
      return depth * Math.sqrt(Math.max(0, p.z ** 2 - (x - p.x) ** 2))
    }
  }
  // Wrap details around the face so the profile stays smooth when rotated.
  function decal(
    depth: (x: number, y: number) => number,
    color: number,
    at: Point,
    w: number,
    h: number,
    bulge: number,
    tilt = 0,
  ) {
    surface(
      color,
      40,
      9,
      (u, v) => {
        const a = Math.PI * 2 * u,
          r = 1 - v * 0.9999
        const x = at[0] + w * r * Math.cos(a)
        const y = at[1] + h * r * Math.sin(a) + (x - at[0]) * tilt
        return [x, y, depth(x, y) + at[2] + bulge * (1 - r * r)]
      },
      true,
    )
  }
  function cord(color: number, radius: number, ...points: Point[]) {
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
    bake(new TubeGeometry(path, 16, radius, 8), color)
    for (const p of [points[0], points[points.length - 1]])
      bake(new SphereGeometry(radius, 12, 8).translate(...p), color)
  }
  function badge(color: number, at: Point, outline: number[][], depth: number, round: number, rotation = 0) {
    const shape = new Shape()
    outline.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)))
    shape.closePath()
    const mesh = new ExtrudeGeometry(shape, {
      depth,
      bevelSegments: 5,
      bevelSize: round,
      bevelThickness: round,
    })
    mesh
      .translate(0, 0, -depth / 2)
      .rotateZ(rotation)
      .translate(...at)
    bake(mesh, color)
  }
  function star(color: number, p: Point, r: number) {
    badge(
      color,
      p,
      Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4
        const s = i % 2 ? r * 0.36 : r
        return [Math.cos(a) * s * 0.84, Math.sin(a) * s]
      }),
      r * 0.17,
      r * 0.075,
    )
  }
  return { batches, bake, part, ball, cord, badge, star, body, surface, decal }
}
