import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createStage } from '../src/three/stage.ts'
for (const [who, name] of ['Zippy', 'Folio', 'Inky'].entries()) {
  test(name + ' GLB has complete articulated meshes and renders a full turn', () => {
    const file = readFileSync('assets/models/' + name + '.glb')
    assert.equal(file.toString('ascii', 0, 4), 'glTF')
    assert.equal(file.readUInt32LE(4), 2)
    assert.equal(file.readUInt32LE(8), file.length)
    const length = file.readUInt32LE(12)
    const doc = JSON.parse(file.toString('utf8', 20, 20 + length))
    const base = 28 + length
    assert.equal(doc.buffers[0].byteLength, file.length - base)
    assert.ok(
      ['body', 'hand', 'eyes', 'pupils', 'brows', 'mouth', 'tongue'].every((part) =>
        doc.nodes.some((n) => n.name === part),
      ),
    )
    for (const {
      primitives: [{ attributes, indices }],
    } of doc.meshes) {
      const pos = doc.accessors[attributes.POSITION]
      const view = doc.bufferViews[doc.accessors[indices].bufferView]
      assert.equal(doc.bufferViews[pos.bufferView].byteStride, 36)
      assert.ok(pos.min.every((v, i) => v < pos.max[i]))
      assert.equal(view.byteLength % 6, 0)
      for (let i = 0; i < view.byteLength; i += 2)
        if (file.readUInt16LE(base + view.byteOffset + i) >= pos.count) assert.fail('Bad mesh index')
    }
    const angles = []
    let draws = 0
    const gl = new Proxy(
      {
        getUniformLocation: (_, key) => key,
        uniform4f: (name, ...values) => {
          if (name === 'pose') angles.push(values[0])
          assert.ok(values.every(Number.isFinite))
        },
        drawElements: () => draws++,
      },
      { get: (target, key) => target[key] ?? (() => true) },
    )
    const draw = createStage(gl, new Uint8Array(file), who)
    for (let i = 0; i <= 12; i++) draw(0, (i * Math.PI) / 6, 0, i / 12, 1)
    assert.equal(draws, doc.meshes.length * 13)
    assert.equal(angles.at(-1) - angles[0], Math.PI * 2)

    // A turn can expose vertices that never reach the edge in the front view.
    // Bound the entire rotating body by its radius, including vertical travel.
    const body = doc.meshes.find((mesh) => mesh.name === 'body').primitives[0]
    const attr = doc.accessors[body.attributes.POSITION]
    const buffer = doc.bufferViews[attr.bufferView]
    let radius = 0
    for (let i = 0; i < attr.count; i++) {
      const start = base + buffer.byteOffset + i * buffer.byteStride
      radius = Math.max(radius, Math.hypot(...[0, 4, 8].map((k) => file.readFloatLE(start + k))))
    }
    assert.ok(radius > 1)
    const uniforms = {}
    gl.uniform4f = (key, ...vector) => {
      uniforms[key] = vector
    }
    for (const motion of [0, 1, 2, 3, 4, 5, 6]) {
      for (let i = 0; i <= 32; i++) {
        const progress = i / 32
        draw(i * 0.25, 2 * Math.PI * progress, 1.1 * progress - 0.55, progress, motion, undefined, progress)
        const reach = (radius + Math.abs(uniforms.pose[3])) * uniforms.mood[3]
        assert.ok(reach < 1, name + ' exceeds the canvas at motion ' + motion)
      }
    }
  })
}
