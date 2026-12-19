import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  createReactionCycle,
  reactionPose,
  reactionLine,
  shows,
  showDuration,
} from '../src/three/homeReactions.ts'
import { createStage, unpackModel } from '../src/three/stage.ts'
for (const [who, name] of ['Zippy', 'Folio', 'Inky', 'Lumi', 'Dash'].entries()) {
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
    const model = unpackModel(new Uint8Array(file))
    assert.equal(model.length, doc.meshes.length)
    for (const mesh of model) {
      assert.equal(mesh.vertices.byteLength % 36, 0)
      assert.equal(mesh.elements.byteLength, mesh.count * 2)
    }
    const kit = unpackModel(new Uint8Array(readFileSync('assets/models/' + name + 'Props.glb')))
    const used = new Set()
    const draw = createStage(gl, model, who, kit)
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
    for (const [move] of shows[who]) {
      for (const side of [-1, 1]) {
        const reaction = { move, side, zone: 0 }
        for (let ms = 1; ms < showDuration; ms += 29) {
          const a = reactionPose(who, reaction, ms)
          if (!a) continue
          const { props, rightGrip, leftGrip, ...rig } = a
          assert.ok([...Object.values(rig), ...(rightGrip ?? []), ...(leftGrip ?? [])].every(Number.isFinite))
          if (ms > 550 && ms < 2350) assert.ok(props.length > 0, move + ' missing props')
          for (const { name: key, ...pose } of props) {
            assert.ok(
              kit.some((mesh) => mesh.name === key),
              move + ' missing ' + key,
            )
            used.add(key)
            assert.ok(Object.values(pose).every(Number.isFinite))
            assert.ok(pose.scale > 0)
          }
          const before = draws
          draw(ms / 1000, a.yaw, a.pitch, 1, 4, undefined, 1, a)
          assert.equal(draws - before, model.length + props.length)
          assert.ok(
            (radius + Math.abs(uniforms.pose[3])) * uniforms.mood[3] < 1,
            name + ' cropped in ' + move,
          )
          if (who === 1) assert.ok(!a.left && !a.wave, 'Folio must keep both hands on the book')
        }
      }
    }
    assert.equal(used.size, kit.length)
    draw.dispose()
  })
}
test('each mascot cycles independently through all five reactions even when tap locations change', () => {
  const next = createReactionCycle()
  for (const list of shows) assert.equal(list.length, 5)
  const taps = [
    [0.1, 0.5],
    [0.5, 0.85],
    [0.5, 0.2],
    [0.9, 0.5],
    [0.5, 0.5],
    [0.1, 0.4],
  ]
  for (let i = 0; i < 12; i++) {
    for (let who = 0; who < 5; who++) {
      const [x, y] = taps[(i + who) % taps.length]
      const reaction = next(who, x, y)
      assert.equal(reaction.move, shows[who][i % 5][0])
      if (x !== 0.5) assert.equal(reaction.side, x < 0.5 ? -1 : 1)
    }
  }
  assert.equal(next(4).move, 'cricket')
  assert.equal(next(4).move, 'jetpack')
  assert.equal(next(0).move, 'archery')
  assert.equal(next(4).move, 'race')
  assert.equal(createReactionCycle()(4).move, 'rockets')
})

test('all 25 Home performances have distinct movement and each mascot has five English and Hindi lines', () => {
  const next = createReactionCycle()
  const performances = new Set()
  for (let who = 0; who < 5; who++) {
    const sequence = Array.from({ length: 5 }, () => next(who, 0.7, 0.5))
    for (const lang of [1, 2]) assert.equal(new Set(sequence.map((r) => reactionLine(who, r, lang))).size, 5)
    for (const reaction of sequence) {
      const samples = [230, 430, 730, 910, 1050].map((time) => reactionPose(who, reaction, time))
      performances.add(JSON.stringify(samples))
      assert.equal(reactionPose(who, reaction, showDuration), undefined)
    }
  }
  assert.equal(performances.size, 25)
})

test('every layer of Lumi’s star sits above the head and moves with the body', () => {
  const { vertices } = unpackModel(new Uint8Array(readFileSync('assets/models/Lumi.glb'))).find(
    (part) => part.name === 'body',
  )
  const p = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4)
  // First surface is the head with 85 cross sections and 72 points per ring.
  const rings = Array.from({ length: 85 }, (_, i) => ({ y: p[i * 72 * 9 + 1], r: p[i * 72 * 9 + 2] / 0.79 }))
  let count = 0
  for (let i = 0; i < p.length; i += 9) {
    const [x, y, z, , , , red, green, blue] = p.subarray(i, i + 9)
    if (y < 0.53 || y > 0.87 || Math.abs(x) > 0.181 || z < 0.1 || red < green || green * 0.65 < blue) continue
    const row = rings.findIndex((pt) => pt.y >= y)
    const a = rings[row - 1],
      b = rings[row]
    const radius = a.r + ((b.r - a.r) * (y - a.y)) / (b.y - a.y)
    assert.ok(z > 0.79 * Math.sqrt(radius * radius - x * x) + 0.007, 'star intersects forehead')
    count++
  }
  assert.equal(count, 64 * 16 * 3)
})
