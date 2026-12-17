import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { loadModel } from '../src/model.js'
import { fit } from '../src/fit.js'
import { clips } from '../src/clips/index.js'

async function exerciseFits(body) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const assets = await Promise.all((body === 'female' ? ['female'] : ['anatomy','shorts']).map(async name => {
    const bytes = await readFile(new URL('../public/models/'+name+'.glb',import.meta.url))
    return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene
  }))
  const model = await loadModel(assets,body), fits = {}
  for (const [id,clip] of Object.entries(clips)) {
    const points = model.extent(clip)
    const views = { front:0, side:Math.PI/2, back:Math.PI, demo:clip.view*Math.PI/180 }
    fits[id] = { legsStill:model.legsStill }
    for (const [name,angle] of Object.entries(views)) {
      const frame = fit(points,angle)
      fits[id][name] = { ...frame, target:frame.target.toArray(), position:frame.position.toArray() }
    }
  }
  return fits
}

console.log(JSON.stringify({ male:await exerciseFits('male'), female:await exerciseFits('female') },(key,value) => typeof value === 'number' ? Math.round(value*1e5)/1e5 : value)) // a hundredth of a millimetre
