import type { Mouth } from '../services/articulation'
import type { ExpoWebGLRenderingContext as GL } from 'expo-gl'
export type PropFrame = {
  name: string
  x: number
  y: number
  z: number
  scale: number
  roll: number
  yaw: number
  pitch: number
}
const vertex = `
attribute vec3 position;
attribute vec3 normal;
attribute vec3 color;
uniform vec4 pose;
uniform vec4 placement;
uniform vec4 grip;
uniform vec4 mood;
uniform vec4 part;
uniform vec4 face;
uniform vec4 look;
uniform vec4 gesture;
varying vec3 vNormal;
varying vec3 vColor;
mat2 turn(float a){
 float c=cos(a),s=sin(a);
 return mat2(c,s,-s,c);
}
void main(){
 vec3 p=position;
 vec3 n=normal;
 vec3 rest=p;
 if(part.x>3.5){
   // Reuse the curved resting lip as a local coordinate system.
   float a=p.x/gesture.w;
   float h=(p.y-gesture.z-.054*a*a)/.067;
   float opening=.019+.108*face.x;
   p.x*=face.y;
   p.y=gesture.z+face.z*a*a+h*opening-.042*face.x;
   if(part.x>4.5 && face.x<.27)p.z-=.21;
 }else if(part.x>2.5){
   float side=part.y>.23?-1.:sign(p.x);
   float center=part.y>.23?-.137:side*.343;
   p.y+=face.w+look.x*side*(p.x-center)+look.y*side;
 }else if(part.x>.5){
   if(part.x>1.5){
     p.x+=look.y;
     p.y+=look.z;
   }
   p.y=part.y+(p.y-part.y)*mood.x;
   n.y/=max(mood.x,.06);
 }
 // Keep animated features on the skin instead of sinking into it.
 if(part.x>.5){
   vec2 delta=p.xy-rest.xy;
   vec2 slope=-normal.xy/max(.42,abs(normal.z));
   p.z+=dot(clamp(slope,vec2(-.85),vec2(.85)),delta)+.12*length(delta);
   if(part.x<2.5)p.z+=.043*(1.-mood.x);
 }
 if(part.z>.5){
   float side=part.z>1.5?-1.:1.;
   vec2 joint=vec2(.76*side,part.w);
   float angle=side>0.?mood.y:gesture.y;
   p.xy=joint+turn(angle)*(p.xy-joint);
   n.xy=turn(angle)*n.xy;
   p.y+=gesture.x;
 }else if(part.z< -1.5){
   p.y+=gesture.x;
 }else if(part.z<-.5){
   p.y+=mood.z;
   p.x+=look.w*.085;
 }
 p.xy=turn(pose.z)*p.xy;
 n.xy=turn(pose.z)*n.xy;
 p.zx=turn(pose.x)*p.zx;
 n.zx=turn(pose.x)*n.zx;
 p.yz=turn(pose.y)*p.yz;
 n.yz=turn(pose.y)*n.yz;
 p.y+=pose.w;
 p=p*placement.w+placement.xyz;
 // Keep the shoulder rooted. Bend the forearm towards a tracked prop,
 // moving the mitten as one rigid piece once it reaches the wrist.
 if(part.z>.5 && grip.w>0.){
   float side=part.z>1.5?-1.:1.;
   float handZ=part.w<-.35?.578:.46;
   vec3 hand=vec3((part.w<-.35?1.019:1.052)*side,part.w,handZ);
   vec2 joint=vec2(.76*side,part.w);
   hand.xy=joint+turn(side>0.?mood.y:gesture.y)*(hand.xy-joint);
   hand.xy=turn(pose.z)*hand.xy;
   hand.zx=turn(pose.x)*hand.zx;
   hand.yz=turn(pose.y)*hand.yz;
   hand.y+=pose.w;
   hand.x+=placement.x;
   float bend=smoothstep(.095,handZ-.12,rest.z);
   p+=bend*grip.w*(vec3(grip.xy/mood.w,grip.z)-hand);
 }
 gl_Position=vec4(p.xy*mood.w,-p.z*.33,1.);
 vNormal=n;vColor=color;
 if(part.x==4. && part.y<.14){
   vColor=mix(vec3(.98,.38,.49),color,smoothstep(.02,.41,face.x));
 }
}`
const fragment = `
precision mediump float;
varying vec3 vNormal;
varying vec3 vColor;
void main(){
 vec3 n=normalize(vNormal);
 vec3 key=normalize(vec3(-.6,.9,.86));
 vec3 h=normalize(key+vec3(0.,0.,1.));
 float light=dot(n,key)*.5+.5;
 float gloss=pow(max(dot(n,h),0.),38.);
 float rim=pow(1.-abs(n.z),3.);
 vec3 tint=mix(vec3(.49,.33,.56),vec3(1.11,1.052,1.01),light);
 vec3 rgb=vColor*tint+gloss*vec3(.125,.104,.093)*smoothstep(.03,.2,max(vColor.g,vColor.r))+rim*(.065+.33*max(.0,n.y))*vec3(.89,.68,.99);
 gl_FragColor=vec4(pow(rgb,vec3(.4545)),1.);
}`

// Only local, packed GLBs have this interleaved layout. Keep the CPU data
// separate from GL handles, which belong to one native surface only.
export function unpackModel(bytes: Uint8Array) {
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + size)))
  function read(view: number) {
    const { byteOffset, byteLength } = doc.bufferViews[view]
    const start = 28 + size + byteOffset
    return bytes.slice(start, start + byteLength)
  }
  return (
    doc.meshes as { name: string; primitives: { attributes: { POSITION: number }; indices: number }[] }[]
  ).map((mesh) => {
    const { attributes, indices } = mesh.primitives[0]
    return {
      name: mesh.name,
      count: doc.accessors[indices].count as number,
      vertices: read(doc.accessors[attributes.POSITION].bufferView),
      elements: read(doc.accessors[indices].bufferView),
    }
  })
}

export function createStage(
  gl: GL,
  model: ReturnType<typeof unpackModel>,
  who: number,
  props: ReturnType<typeof unpackModel> = [],
) {
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('Shader failed')
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Program failed')
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 0)
  const locations = ['position', 'normal', 'color'].map((k) => gl.getAttribLocation(program, k))
  for (const loc of locations) gl.enableVertexAttribArray(loc)
  const grip = gl.getUniformLocation(program, 'grip')
  const placement = gl.getUniformLocation(program, 'placement')
  const [pose, mood, part, face, look, gesture] = ['pose', 'mood', 'part', 'face', 'look', 'gesture'].map(
    (k) => gl.getUniformLocation(program, k),
  )
  function upload(buffer: Uint8Array, target: number) {
    const handle = gl.createBuffer()!
    gl.bindBuffer(target, handle)
    gl.bufferData(target, buffer, gl.STATIC_DRAW)
    return handle
  }
  const store = ({ name, count, vertices, elements }: (typeof model)[number]) => ({
    name,
    count,
    vertices: upload(vertices, gl.ARRAY_BUFFER),
    elements: upload(elements, gl.ELEMENT_ARRAY_BUFFER),
  })
  const pieces = model.map(store)
  const library = new Map(props.map((p) => [p.name, p]))
  const cached = new Map<string, ReturnType<typeof store>>()
  function render(piece: ReturnType<typeof store>) {
    gl.bindBuffer(gl.ARRAY_BUFFER, piece.vertices)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, piece.elements)
    locations.forEach((loc, i) => gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, i * 12))
    gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_SHORT, 0)
  }
  const lumi = who === 3
  const dash = who === 4
  if (lumi || dash) who = 2
  const tempo = dash ? 2.7 : lumi ? 2.28 : [2.9, 1.7, 1.38][who]
  const feature: Record<string, number> = { eyes: 1, pupils: 2, brows: 3, mouth: 4, tongue: 5 }
  const joint: Record<string, number> = { hand: 1, left: 2, accent: -1, book: -2 }
  let jaw = 0,
    width = 1,
    joy = 0,
    care = 0,
    listen = 0,
    think = 0,
    tired = 0,
    previous = -1
  const draw = (
    time: number,
    yaw: number,
    pitch: number,
    beat: number,
    motion: number,
    voice?: Mouth & { motion?: number; reaction?: boolean },
    touch = 1,
    action?: {
      roll: number
      lift: number
      gazeX: number
      gazeY: number
      wave: number
      left?: number
      book?: number
      shrink?: number
      squint?: number
      smile?: number
      shift?: number
      rightGrip?: number[]
      leftGrip?: number[]
      props?: PropFrame[]
    },
  ) => {
    const state = voice?.motion ?? motion
    const dt = previous < 0 || time < previous ? 0.2 : Math.min(0.2, time - previous)
    previous = time
    const mix = 1 - Math.exp(-dt * 9)
    joy += (Number(state === 4) - joy) * mix
    care += (Number(state === 3) - care) * mix
    listen += (Number(state === 2) - listen) * mix
    think += (Number(state === 5) - think) * mix
    tired += (Number(state === 6) - tired) * mix
    const open = voice?.open ?? 0
    jaw += (open - jaw) * (1 - Math.exp(-dt * (open > jaw ? 47 : 31)))
    width += (1 + jaw * ((voice?.wide ?? 0) * 0.91 - 0.47) - width) * (1 - Math.exp(-dt * 28))
    const t = time * tempo,
      bounce = Math.sin(t),
      energy = Math.sin(beat * Math.PI)
    const calm = care + listen + tired
    // Taps trigger different physical actions. Keep a gentle response
    // while listening or comforting someone and leave speech unobstructed.
    const lively = Math.max(0, 1 - calm)
    const tap = Math.sin(Math.PI * touch) ** 2 * lively
    const spin = who === 2 ? (touch - Math.sin(touch * Math.PI * 2) / (2 * Math.PI)) * Math.PI * 2 : 0
    const blink = Math.max(0.075, Math.min(1, Math.abs((time % 4.1) - 3.7) * 10))
    const eyes =
      blink * (1 - 0.41 * tap) * (1 - 0.36 * tired - 0.11 * care - 0.18 * joy - 0.23 * joy * energy)
    const nod = energy * (0.08 + 0.08 * calm) * Math.sin(beat * 8) + 0.047 * jaw
    const lift =
      bounce * (lumi ? 0.105 : [0.036, 0.026, 0.076][who]) +
      energy * (0.082 + 0.099 * joy - 0.067 * calm) -
      0.05 * tired
    const wave =
      who === 1
        ? 0
        : energy * (0.42 + 0.77 * joy + 0.28 * Math.sin(beat * 17)) * (1 - 0.77 * calm) +
          0.073 * bounce +
          0.24 * jaw
    const book =
      who === 1 ? 0.417 * tap - 0.052 * jaw - 0.064 * think - 0.046 * listen + 0.05 * joy * energy : 0
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (action?.props?.length) {
      gl.uniform4f(part, 0, 0, 0, 0)
      gl.uniform4f(mood, 1, 0, 0, 1)
      for (const prop of action.props) {
        let piece = cached.get(prop.name)
        if (!piece) {
          const mesh = library.get(prop.name)
          if (!mesh) continue
          piece = store(mesh)
          cached.set(prop.name, piece)
        }
        gl.uniform4f(placement, prop.x, prop.y, prop.z, prop.scale)
        gl.uniform4f(pose, prop.yaw, prop.pitch, prop.roll, 0)
        render(piece)
      }
    }
    gl.uniform4f(placement, action?.shift ?? 0, 0, 0, 1)
    gl.uniform4f(
      pose,
      yaw + (touch < 1 && lively > 0.98 ? spin : 0) + 0.052 * Math.sin(t * 0.58) + 0.09 * think * Math.sin(t),
      pitch + 0.085 + nod + 0.105 * tired - 0.055 * think,
      (action?.roll ?? 0) +
        0.034 * bounce +
        energy * (0.11 - 0.21 * calm) -
        0.103 * care -
        0.084 * listen +
        0.133 * think +
        0.056 * joy * Math.sin(2 * t),
      (action?.lift ?? 0) + lift - 0.054 + (who === 1 ? -0.066 : 0.097) * tap,
    )
    gl.uniform4f(
      mood,
      eyes * (1 - (action?.squint ?? 0)),
      (action?.wave ?? 0) + wave + (who === 0 || dash ? tap * (1.01 + 0.42 * Math.sin(touch * 26)) : 0),
      0.07 * Math.sin(t * 1.73) + 0.11 * jaw + 0.14 * energy * joy,
      // Reserve headroom for the raised hands, floating accents and tap bounce.
      [0.49, 0.55, 0.525][who] - energy * 0.024 - tap * 0.014 - (action?.shrink ?? 0),
    )
    gl.uniform4f(
      face,
      voice?.reaction ? jaw : Math.max(jaw, 0.37 * tap, action?.smile ?? 0),
      width + 0.097 * joy - 0.125 * care,
      0.049 + 0.044 * joy - 0.096 * care - 0.052 * tired - 0.034 * listen - 0.042 * think - 0.037 * jaw,
      0.024 * joy + 0.023 * listen - 0.04 * tired + 0.01 * care,
    )
    gl.uniform4f(
      look,
      -0.36 * care - 0.14 * listen + 0.095 * joy,
      (action?.gazeX ?? 0) + 0.026 * think + 0.007 * Math.sin(t * 0.73),
      (action?.gazeY ?? 0) + 0.041 * think - 0.026 * tired - 0.011 * care,
      joy,
    )
    gl.uniform4f(
      gesture,
      book + (action?.book ?? 0),
      who === 1 ? 0 : (action?.left ?? 0) - 0.84 * joy * energy - 0.076 * bounce - 0.12 * jaw,
      [-0.29, -0.208, -0.248][who],
      [0.24, 0.176, 0.19][who],
    )
    for (const piece of pieces) {
      gl.uniform4f(
        part,
        feature[piece.name] ?? 0,
        [0.27, 0.155, 0.12][who],
        joint[piece.name] ?? 0,
        [-0.422, -0.61, -0.256][who],
      )
      if (piece.name === 'hand' || piece.name === 'left') {
        const aim = piece.name === 'hand' ? action?.rightGrip : action?.leftGrip
        if (aim) gl.uniform4f(grip, aim[0], aim[1], aim[2], aim[3])
        else gl.uniform4f(grip, 0, 0, 0, 0)
      }
      render(piece)
    }
    gl.endFrameEXP?.()
  }
  draw.dispose = () => {
    for (const piece of [...pieces, ...cached.values()]) {
      gl.deleteBuffer(piece.vertices)
      gl.deleteBuffer(piece.elements)
    }
    gl.deleteProgram(program)
  }
  return draw
}
