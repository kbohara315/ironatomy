import { defineConfig, transformWithOxc } from 'vite'
import type { Rolldown } from 'vite'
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
      for (const file of [...(await readdir('src/clips')).filter(f => f.endsWith('.ts')).map(f => 'src/clips/'+f),
        'src/model.ts','src/solver.ts','src/props.ts','src/fit.ts','src/motion.ts','tools/fits.ts','public/models/anatomy.glb','public/models/shorts.glb','public/models/female.glb']) this.addWatchFile(resolve(file))
      const { stdout } = await run(process.execPath,['tools/fits.ts'],{ maxBuffer:8*1024*1024 })
      // Millimetres are plenty for camera framing, and the shorter numbers save 15 kB gzipped.
      return 'export default '+JSON.stringify(JSON.parse(stdout),(key,value) => typeof value === 'number' ? Math.round(value*1000)/1000 : value)
    },
  }],
})
