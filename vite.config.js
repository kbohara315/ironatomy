import { defineConfig } from 'vite'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const run = promisify(execFile)
export default defineConfig({
  plugins:[{
    name:'version-service-worker',
    apply:'build',
    // The app shell is saved for offline use. Pictures and other alphabets are saved when first shown.
    async writeBundle({ dir }, bundle) {
      const files = ['./',...Object.keys(bundle).filter(name => /\.(js|css)$|-latin-wght/.test(name)),
        ...['anatomy','shorts','skeletal'].map(name => 'models/'+name+'.glb'),'mark.svg']
      const hash = createHash('sha256')
      for (const name of (await readdir(dir,{ recursive:true })).sort()) if (/\.\w+$/.test(name)) hash.update(name).update(await readFile(resolve(dir,name)))
      const sw = await readFile(resolve(dir,'sw.js'),'utf8')
      await writeFile(resolve(dir,'sw.js'),sw.replace('__VERSION__',hash.digest('hex').slice(0,12)).replace("['__FILES__']",JSON.stringify(files)))
    },
  },{
    name:'exercise-fits',
    resolveId(id) { if (id === 'virtual:exercise-fits') return '\0'+id },
    async load(id) {
      if (id !== '\0virtual:exercise-fits') return
      for (const file of [...(await readdir('src/clips')).filter(f => f.endsWith('.js')).map(f => 'src/clips/'+f),
        'src/model.js','src/solver.js','src/props.js','src/fit.js','src/motion.js','tools/fits.mjs','public/models/anatomy.glb','public/models/shorts.glb','public/models/female.glb']) this.addWatchFile(resolve(file))
      const { stdout } = await run(process.execPath,['tools/fits.mjs'],{ maxBuffer:8*1024*1024 })
      return 'export default '+stdout
    },
  }],
})
