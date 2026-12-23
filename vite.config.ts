import { defineConfig, transformWithOxc } from 'vite'
import type { Rolldown } from 'vite'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'

const run = promisify(execFile)
// Every file the fits script loads, found by following its relative imports, so the list cannot go stale.
async function fitInputs(file = resolve('tools/fits.ts'), found = new Set<string>()) {
  if (found.has(file)) return found
  found.add(file)
  if (file.endsWith('.ts')) for (const [,path] of (await readFile(file,'utf8')).matchAll(/^(?:import|export) (?!type ).*from '(\..+?)'/gm)) await fitInputs(resolve(dirname(file),path),found)
  return found
}
const hashFiles = async (files: string[]) => {
  const hash = createHash('sha256').update(process.version)
  for (const file of files) hash.update(file).update(await readFile(file))
  return hash.digest('hex')
}

export default defineConfig({
  // three.js rarely changes. In its own files, an app update does not download it again.
  build:{ rolldownOptions:{ output:{ codeSplitting:{ groups:[
    { name:'three-core', test:/[\\/]three\.core\.js$/ },
    { name:'three', test:/node_modules[\\/]three[\\/]/ },
  ] } } } },
  plugins:[{
    name:'version-service-worker',
    apply:'build',
    // The app shell is saved for offline use. Pictures and other alphabets are saved when first shown.
    async writeBundle({ dir }, bundle) {
      const files = ['./',...Object.keys(bundle).filter(name => /\.(js|css)$|-latin-wght/.test(name)),
        'mark.svg','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png']
      const hash = createHash('sha256')
      for (const name of (await readdir(dir!,{ recursive:true })).sort()) if (/\.\w+$/.test(name) && name !== 'sw.js') hash.update(name).update(await readFile(resolve(dir!,name)))
      const { code } = await transformWithOxc(await readFile('src/sw.ts','utf8'),'sw.ts')
      hash.update(code)
      await writeFile(resolve(dir!,'sw.js'),code.replace('__VERSION__',hash.digest('hex').slice(0,12)).replace(/\[['"]__FILES__['"]\]/,JSON.stringify(files)))
    },
  },{
    // Every visit imports these right after the entry script; fetch them alongside it.
    name:'preload-viewer',
    apply:'build',
    transformIndexHtml:{ order:'post', handler(html,{ bundle }) {
      const chunks = new Set<string>()
      const add = (name: string) => { if (!chunks.has(name) && bundle![name]) { chunks.add(name); (bundle![name] as Rolldown.OutputChunk).imports.forEach(add) } }
      for (const chunk of Object.values(bundle!)) if (/\/src\/(clips\/index|model|viewer)\.ts$/.test((chunk as Rolldown.OutputChunk).facadeModuleId!)) add(chunk.fileName)
      return [...chunks].filter(name => !html.includes(name)).map(name => ({ tag:'link', attrs:{ rel:'modulepreload', crossorigin:true, href:'./'+name }, injectTo:'head' }))
    } },
  },{
    name:'exercise-fits',
    resolveId(id) { if (id === 'virtual:exercise-fits') return '\0'+id },
    async load(id) {
      if (id !== '\0virtual:exercise-fits') return
      const files = [...await fitInputs(),...['public/models/anatomy.glb','public/models/shorts.glb','public/models/female.glb','node_modules/three/package.json'].map(file => resolve(file))]
      for (const file of files) this.addWatchFile(file)
      // The script takes seconds, so its answer is kept until an input changes. A missing or broken cache means running it again.
      const cache = resolve('node_modules/.cache/ironatomy/fits.json'), key = await hashFiles(files)
      let fits = await readFile(cache,'utf8').then(JSON.parse).then(saved => saved.key === key ? saved.fits : undefined).catch(() => {})
      if (!fits) {
        fits = JSON.parse((await run(process.execPath,['tools/fits.ts'],{ maxBuffer:8*1024*1024 })).stdout)
        // An input edited during the run would file the new answer under the old key.
        if (await hashFiles(files) === key) await mkdir(dirname(cache),{ recursive:true }).then(() => writeFile(cache,JSON.stringify({ key, fits }))).catch(() => {})
      }
      // Millimetres are plenty for camera framing, and the shorter numbers save 15 kB gzipped.
      return 'export default '+JSON.stringify(fits,(key,value) => typeof value === 'number' ? Math.round(value*1000)/1000 : value)
    },
  }],
})
