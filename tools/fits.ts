import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { loadModel } from '../src/model.ts'
import { fit } from '../src/fit.ts'
import { clips } from '../src/clips/index.ts'
import type { Body, CameraView, Fits } from '../src/types.ts'

async function exerciseFits(body: Body) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const assets = await Promise.all((body === 'female' ? ['female'] : ['anatomy','shorts']).map(async name => {
    const bytes = await readFile(new URL('../public/models/'+name+'.glb',import.meta.url))
    return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene
  }))
  const model = await loadModel(assets,body), fits: Fits[Body] = {}
  for (const [id,clip] of Object.entries(clips)) {
    const points = model.extent(clip)
    const views = { front:0, side:Math.PI/2, back:Math.PI, demo:clip.view*Math.PI/180 }
    fits[id] = { legsStill:model.legsStill } as Fits[Body][string] // the views are filled in below
    for (const [name,angle] of Object.entries(views)) {
      const frame = fit(points,angle)
      fits[id][name as CameraView] = { ...frame, target:frame.target.toArray(), position:frame.position.toArray() }
    }
  }
  return fits
}

console.log(JSON.stringify({ male:await exerciseFits('male'), female:await exerciseFits('female') },(key,value) => typeof value === 'number' ? Math.round(value*1e5)/1e5 : value)) // a hundredth of a millimetre
