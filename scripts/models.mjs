import { kits } from './props.mjs'
import { companion } from '../src/three/companions.ts'
import { writeFileSync, mkdirSync } from 'node:fs'

// Bake soft contact shadows from a sphere of orthographic depth maps.
// All the lighting here is computed at export time, never on the phone.
function shade(parts) {
  const side = 128
  const mesh = parts.map(({ positions: p, indices }) => ({
    p,
    indices,
    projected: new Float32Array(p.length / 3),
    occlusion: new Float32Array(p.length / 9),
  }))
  const zbuffer = new Float32Array(side * side)
  const directions = 48
  for (let k = 0; k < directions; k++) {
    zbuffer.fill(-Infinity)
    const a = k * 2.39996,
      h = (2 * (k + 0.5)) / directions - 1,
      r = Math.sqrt(1 - h * h),
      c = Math.cos(a),
      s = Math.sin(a)
    for (const { p, indices, projected: q } of mesh) {
      for (let i = 0, j = 0; i < p.length; i += 9, j += 3) {
        const offset = p[i] * c + p[i + 2] * s
        q[j] = 64 + 36 * (p[i] * s - p[i + 2] * c)
        q[j + 1] = 64 + 36 * (p[i + 1] * r - offset * h)
        q[j + 2] = offset * r + p[i + 1] * h
      }
      for (let i = 0; i < indices.length; i += 3) {
        const u = indices[i] * 3,
          v = indices[i + 1] * 3,
          w = indices[i + 2] * 3
        const x = q[u],
          y = q[u + 1],
          dx = q[v] - x,
          dy = q[v + 1] - y,
          ex = q[w] - x,
          ey = q[w + 1] - y
        const area = dx * ey - dy * ex
        if (Math.abs(area) < 0.001) continue
        const right = Math.max(x, q[v], q[w]),
          bottom = Math.max(y, q[v + 1], q[w + 1])
        for (let py = Math.ceil(Math.min(y, q[v + 1], q[w + 1])); py <= bottom; py++)
          for (let px = Math.ceil(Math.min(x, q[v], q[w])); px <= right; px++) {
            const b = ((px - x) * ey - (py - y) * ex) / area,
              d = (dx * (py - y) - dy * (px - x)) / area
            if (b >= 0 && d >= 0 && b + d <= 1) {
              const index = py * side + px
              zbuffer[index] = Math.max(zbuffer[index], q[u + 2] * (1 - b - d) + b * q[v + 2] + d * q[w + 2])
            }
          }
      }
    }
    for (const { p, projected: q, occlusion } of mesh) {
      for (let i = 0, j = 0; i < p.length; i += 9, j += 3) {
        const cosine = p[i + 3] * c * r + p[i + 4] * h + p[i + 5] * s * r
        if (cosine <= 0.14) continue
        const depth = zbuffer[Math.round(q[j]) + Math.round(q[j + 1]) * side] - q[j + 2]
        if (depth > 0.015 / cosine) occlusion[i / 9] += (cosine * 4) / directions
      }
    }
  }
  for (const { p, indices, occlusion } of mesh) {
    for (let iteration = 0; iteration < 4; iteration++) {
      const weights = new Float32Array(occlusion.length).fill(1)
      const next = occlusion.slice()
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i],
          b = indices[i + 1],
          c = indices[i + 2]
        next[a] += occlusion[b] + occlusion[c]
        next[b] += occlusion[a] + occlusion[c]
        next[c] += occlusion[a] + occlusion[b]
        weights[a] += 2
        weights[b] += 2
        weights[c] += 2
      }
      for (let i = 0; i < next.length; i++) occlusion[i] = next[i] / weights[i]
    }
    for (let i = 0; i < p.length; i += 9) {
      const light = 1 - Math.min(0.35, occlusion[i / 9] * 0.39)
      for (let c = 6; c < 9; c++) p[i + c] = (p[i + c] * light) ** 2.2
    }
  }
}
mkdirSync('assets/models', { recursive: true })
for (const [who, name] of ['Zippy', 'Folio', 'Inky', 'Lumi', 'Dash'].entries()) {
  if (process.argv[2] && process.argv[2] !== name) continue
  const parts = companion(who)
  shade(Object.values(parts))
  write(name, parts)
}
if (!process.argv[2] || process.argv[2] === 'props') {
  for (const [name, parts] of Object.entries(kits())) {
    for (const part of Object.values(parts)) shade([part])
    write(name + 'Props', parts)
  }
}
function write(name, parts) {
  const gltf = {
    asset: { version: '2.0', generator: 'Nibloft' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    buffers: [{ byteLength: 0 }],
    bufferViews: [],
    accessors: [],
    materials: [{ doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.49 } }],
  }
  const chunks = []
  function add(data, target, extra = {}) {
    const array = Buffer.from(data.buffer)
    const byteOffset = gltf.buffers[0].byteLength
    chunks.push(array, Buffer.alloc(-array.length & 3))
    gltf.buffers[0].byteLength += (array.length + 3) & ~3
    return gltf.bufferViews.push({ buffer: 0, byteOffset, byteLength: array.length, target, ...extra }) - 1
  }
  for (const [part, { positions, indices }] of Object.entries(parts)) {
    if (!indices.length) continue
    const points = new Float32Array(positions),
      count = points.length / 9
    if (count > 65535) throw Error('Split the mesh')
    const view = add(points, 34962, { byteStride: 36 })
    const attributes = {}
    for (const [i, attr] of ['POSITION', 'NORMAL', 'COLOR_0'].entries()) {
      const extra = {}
      if (!i)
        for (const key of ['min', 'max'])
          extra[key] = [0, 1, 2].map((c) => Math[key](...points.filter((_, j) => j % 9 === c)))
      attributes[attr] =
        gltf.accessors.push({
          bufferView: view,
          byteOffset: i * 12,
          componentType: 5126,
          count,
          type: 'VEC3',
          ...extra,
        }) - 1
    }
    const index =
      gltf.accessors.push({
        bufferView: add(new Uint16Array(indices), 34963),
        componentType: 5123,
        count: indices.length,
        type: 'SCALAR',
      }) - 1
    const mesh =
      gltf.meshes.push({ name: part, primitives: [{ attributes, indices: index, material: 0 }] }) - 1
    gltf.scenes[0].nodes.push(gltf.nodes.push({ name: part, mesh }) - 1)
  }
  const json = JSON.stringify(gltf)
  const header = Buffer.from(json.padEnd((json.length + 3) & ~3))
  const data = Buffer.concat(chunks)
  const words = (...array) => Buffer.from(new Uint32Array(array).buffer)
  const file = Buffer.concat([
    words(0x46546c67, 2, 28 + header.length + data.length, header.length, 0x4e4f534a),
    header,
    words(data.length, 0x004e4942),
    data,
  ])
  writeFileSync('assets/models/' + name + '.glb', file)
  console.log(name, file.length)
}
