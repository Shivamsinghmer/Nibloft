import type { ExpoWebGLRenderingContext as GL } from 'expo-gl'
const vertex = `
attribute vec3 position;
attribute vec3 normal;
attribute vec3 color;
uniform vec4 pose;
uniform vec4 mood;
uniform vec4 part;
varying vec3 vNormal;
varying vec3 vColor;
mat2 turn(float a){
 float c=cos(a),s=sin(a);
 return mat2(c,s,-s,c);
}
void main(){
 vec3 p=position;
 vec3 n=normal;
 if(part.x>0.5){
   p.z+=.115*(1.-mood.x);
   p.y=part.y+(p.y-part.y)*mood.x;
   n.y/=mood.x;
 }
 if(part.z>0.5){
   vec2 joint=vec2(.76,part.w);
   p.xy=joint+turn(mood.y)*(p.xy-joint);
   n.xy=turn(mood.y)*n.xy;
 }
 if(part.z<-.5) p.y+=mood.z;
 p.xy=turn(pose.z)*p.xy;
 n.xy=turn(pose.z)*n.xy;
 p.zx=turn(pose.x)*p.zx;
 n.zx=turn(pose.x)*n.zx;
 p.yz=turn(pose.y)*p.yz;
 n.yz=turn(pose.y)*n.yz;
 p.y+=pose.w;
 gl_Position=vec4(p.xy*mood.w,-p.z*.33,1.);
 vNormal=n;vColor=color;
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

export function createStage(gl: GL, bytes: Uint8Array, who: number) {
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
  const [pose, mood, part] = ['pose', 'mood', 'part'].map((k) => gl.getUniformLocation(program, k))
  // Only our packed GLBs use this interleaved float layout. No remote meshes.
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + size)))
  function upload(view: number, target: number) {
    const { byteOffset, byteLength } = doc.bufferViews[view]
    const start = 28 + size + byteOffset
    const handle = gl.createBuffer()!
    gl.bindBuffer(target, handle)
    gl.bufferData(target, bytes.slice(start, start + byteLength), gl.STATIC_DRAW)
    return handle
  }
  const pieces = (
    doc.meshes as { name: string; primitives: { attributes: { POSITION: number }; indices: number }[] }[]
  ).map((mesh) => {
    const { attributes, indices } = mesh.primitives[0]
    return {
      name: mesh.name,
      count: doc.accessors[indices].count,
      vertices: upload(doc.accessors[attributes.POSITION].bufferView, gl.ARRAY_BUFFER),
      elements: upload(doc.accessors[indices].bufferView, gl.ELEMENT_ARRAY_BUFFER),
    }
  })
  const tempo = [2.9, 1.7, 1.38][who]
  return (time: number, yaw: number, pitch: number, beat: number, motion: number) => {
    const t = time * tempo
    const bounce = Math.sin(t)
    const energy = Math.sin(beat * Math.PI)
    const blink = Math.max(0.075, Math.min(1, Math.abs((time % 4.1) - 3.7) * 10))
    const lift = bounce * [0.036, 0.026, 0.076][who] + energy * (motion === 2 ? 0.04 : 0.16)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform4f(
      pose,
      yaw + 0.052 * Math.sin(t * 0.58),
      pitch + 0.085,
      0.034 * bounce + energy * (motion === 2 ? -0.09 : 0.1),
      lift - 0.054,
    )
    const wave = who === 1 ? 0.028 * bounce : energy * (1.1 + 0.42 * Math.sin(beat * 17)) + 0.13 * bounce
    gl.uniform4f(mood, blink, wave, 0.07 * Math.sin(t * 1.73), 0.565)
    for (const piece of pieces) {
      gl.uniform4f(
        part,
        piece.name === 'eyes' ? 1 : 0,
        who === 0 ? 0.27 : who === 2 ? 0.12 : 0.155,
        piece.name === 'hand' ? 1 : piece.name === 'accent' ? -1 : 0,
        [-0.422, -0.61, -0.256][who],
      )
      gl.bindBuffer(gl.ARRAY_BUFFER, piece.vertices)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, piece.elements)
      locations.forEach((loc, i) => gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, i * 12))
      gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_SHORT, 0)
    }
    gl.endFrameEXP()
  }
}
