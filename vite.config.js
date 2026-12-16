import { defineConfig } from 'vite'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const run = promisify(execFile)
export default defineConfig({
  plugins:[{
    name:'version-service-worker',
    apply:'build',
    async closeBundle() {
      const sw = await readFile('dist/sw.js','utf8')
      await writeFile('dist/sw.js',sw.replace('__BUILD_VERSION__',randomUUID()))
    },
  },{
    name:'exercise-fits',
    resolveId(id) { if (id === 'virtual:exercise-fits') return '\0'+id },
    async load(id) {
      if (id !== '\0virtual:exercise-fits') return
      for (const file of [...(await readdir('src/clips')).filter(f => f.endsWith('.js')).map(f => 'src/clips/'+f),
        'src/model.js','src/solver.js','src/props.js','src/fit.js','src/motion.js','tools/fits.mjs','public/models/anatomy.glb','public/models/shorts.glb']) this.addWatchFile(resolve(file))
      const { stdout } = await run(process.execPath,['tools/fits.mjs'],{ maxBuffer:8*1024*1024 })
      return 'export default '+stdout
    },
  }],
})
