// git show 8e9520b:public/models/anatomy.glb > /tmp/ironatomy-original.glb
// node tools/split-model.mjs /tmp/ironatomy-original.glb
// Lossless: retain decoded attribute bytes, triangle order, rig and asset attribution.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { regions } from '../src/catalog.js'

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const bytes = readFileSync(process.argv[2])
const jsonLength = bytes.readUInt32LE(12)
const source = JSON.parse(bytes.subarray(20,20+jsonLength))
const binary = bytes.subarray(28+jsonLength)
function decode(view, filtered) {
  const ext = view.extensions?.EXT_meshopt_compression
  if (!ext) return binary.subarray(view.byteOffset,view.byteOffset+view.byteLength)
  const out = new Uint8Array(view.byteLength)
  MeshoptDecoder.decodeGltfBuffer(out,ext.count,ext.byteStride,binary.subarray(ext.byteOffset,ext.byteOffset+ext.byteLength),ext.mode,filtered ? ext.filter : undefined)
  return out
}
const decoded = source.bufferViews.map(view => decode(view,true))
const filtered = source.bufferViews.map(view => decode(view,false))
const sizes = { 5120:1, 5121:1, 5122:2, 5123:2, 5125:4, 5126:4 }
const components = { SCALAR:1, VEC2:2, VEC3:3, VEC4:4, MAT4:16 }
function accessor(id) {
  const a = source.accessors[id], size = sizes[a.componentType]*components[a.type]
  const stride = source.bufferViews[a.bufferView].byteStride ?? size
  const out = new Uint8Array(a.count*size)
  for (let i=0; i<a.count; i++) out.set(decoded[a.bufferView].subarray((a.byteOffset??0)+i*stride,(a.byteOffset??0)+i*stride+size),i*size)
  return { a, size, out }
}
const sculpted = new Set(Object.keys(regions).filter(cell => cell>=420 && cell<=433).map(cell => regions[cell]))
for (const mode of ['muscular','skeletal']) {
  const gltf = structuredClone(source)
  delete gltf.animations
  gltf.accessors = []; gltf.bufferViews = []
  const chunks = []
  let offset = 0, fallback = 0
  function add(a, raw, size, indices = false, filter, expected) {
    const count = raw.length/size, stride = indices ? size : Math.ceil(size/4)*4
    const padded = new Uint8Array(count*stride)
    for (let i=0; i<count; i++) padded.set(raw.subarray(i*size,(i+1)*size),i*stride)
    const mode = indices ? 'TRIANGLES' : 'ATTRIBUTES'
    const encoded = MeshoptEncoder.encodeGltfBuffer(padded,count,stride,mode)
    const check = new Uint8Array(padded.length)
    MeshoptDecoder.decodeGltfBuffer(check,count,stride,encoded,mode,filter)
    assert.deepEqual(check,expected ?? padded,'compression must be byte exact')
    const view = { buffer:1, byteOffset:fallback, byteLength:padded.length,
      ...(indices ? {} : { byteStride:stride }), extensions:{ EXT_meshopt_compression:{ buffer:0, byteOffset:offset, byteLength:encoded.length, byteStride:stride, count, mode, ...(filter ? {filter} : {}) } } }
    const id = gltf.accessors.length
    gltf.accessors.push({ ...a, count, byteOffset:0, bufferView:gltf.bufferViews.length })
    gltf.bufferViews.push(view)
    chunks.push(Buffer.from(encoded),Buffer.alloc((4-encoded.length%4)%4))
    offset += Math.ceil(encoded.length/4)*4
    fallback += padded.length
    return id
  }
  const primitives = []
  for (const primitive of source.meshes[0].primitives) {
    const name = source.materials[primitive.material].name
    if (mode==='skeletal' && name!=='bones') continue
    const uv = accessor(primitive.attributes.TEXCOORD_0).out
    const values = new DataView(uv.buffer)
    const cell = vertex => Math.floor(values.getFloat32(vertex*8,true)*512)
    const index = accessor(primitive.indices)
    const get = new DataView(index.out.buffer)
    const read = i => index.size===2 ? get.getUint16(i*2,true) : get.getUint32(i*4,true)
    const hidden = c => mode==='muscular' && (c===17 || c===18 || (!(c>=420 && c<=433) && sculpted.has(regions[c])))
    const kept = []
    for (let i=0; i<index.a.count; i+=3) {
      const triangle = [read(i),read(i+1),read(i+2)]
      if (triangle.every(v=>hidden(cell(v)))) {
        assert.ok(triangle.every(v=>cell(v)===cell(triangle[0])),'transparent triangles must stay inside a cell')
      } else kept.push(...triangle)
    }
    const vertices = [...new Set(kept)], remap = new Map(vertices.map((v,i)=>[v,i]))
    const attributes = {}
    for (const [name,id] of Object.entries(primitive.attributes)) {
      const a = source.accessors[id], view = source.bufferViews[a.bufferView]
      const stride = view.byteStride ?? sizes[a.componentType]*components[a.type]
      const raw = new Uint8Array(vertices.length*stride), expected = new Uint8Array(raw.length)
      vertices.forEach((v,i)=>{
        const start = (a.byteOffset??0)+v*stride
        raw.set(filtered[a.bufferView].subarray(start,start+stride),i*stride)
        expected.set(decoded[a.bufferView].subarray(start,start+stride),i*stride)
      })
      attributes[name] = add(a,raw,stride,false,view.extensions?.EXT_meshopt_compression?.filter,expected)
    }
    const typed = index.size===2 ? new Uint16Array(kept.map(v=>remap.get(v))) : new Uint32Array(kept.map(v=>remap.get(v)))
    primitives.push({ ...primitive, attributes, indices:add(index.a,new Uint8Array(typed.buffer),index.size,true) })
    console.log(mode,name,kept.length/3,'triangles;',vertices.length,'vertices')
  }
  gltf.meshes[0].primitives = primitives
  for (const skin of gltf.skins) {
    const {a,out,size} = accessor(skin.inverseBindMatrices)
    skin.inverseBindMatrices = add(a,out,size)
  }
  gltf.buffers = [{byteLength:offset},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}]
  let json = Buffer.from(JSON.stringify(gltf))
  json = Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)])
  const bin = Buffer.concat(chunks), header = Buffer.alloc(20), binHeader = Buffer.alloc(8)
  header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2,4); header.writeUInt32LE(28+json.length+bin.length,8)
  header.writeUInt32LE(json.length,12); header.writeUInt32LE(0x4e4f534a,16)
  binHeader.writeUInt32LE(bin.length); binHeader.writeUInt32LE(0x004e4942,4)
  writeFileSync('public/models/'+(mode==='muscular'?'anatomy':'skeletal')+'.glb',Buffer.concat([header,json,binHeader,bin]))
}
