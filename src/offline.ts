// Read as the page loads: another tab can switch workers before startOffline runs. Blocked site data makes it throw.
let controller: ServiceWorker | null = null
try { controller = navigator.serviceWorker?.controller ?? null } catch {}

const models = () => [...new Set(performance.getEntriesByType('resource').map(entry => entry.name).filter(name => /\/models\/[\w-]+\.glb$/.test(name)))]

// Registers the service worker and reports a waiting update.
// offer(apply) is called when a new version is ready; apply() activates it, after which every open tab reloads once.
// images() lists the picture addresses on screen, to be saved once the worker controls the page.
// Blocked site data makes these APIs throw; none of it may reach the caller.
export async function startOffline({ offer, images }: { offer(apply: () => void): void; images(): string[] }): Promise<void> {
  if (!import.meta.env.PROD) return
  try {
    const worker = navigator.serviceWorker
    if (!worker) return
    let reloading = false
    const changed = () => {
      if (reloading) return
      // Activation deleted the old build's files, so a page from that build could no longer load its lazy chunks.
      if (controller) {
        reloading = true
        location.reload()
        return
      }
      controller = worker.controller
      // The first pictures and models were fetched before the worker could save them.
      for (const url of [...images(),...models()]) fetch(url).catch(() => {})
    }
    worker.addEventListener('controllerchange', changed)
    if (worker.controller !== controller) changed()
    // A first visit may end before the worker takes over. Its install copies models from any ironatomy- cache.
    if (!worker.controller) try {
      const cache = await caches.open('ironatomy-first')
      await Promise.all(models().map(url => cache.add(url).catch(console.warn))) // one by one: a model that failed must not drop the rest
    } catch (error) {
      console.warn(error)
    }
    const registration = await worker.register('./sw.js')

    let offered: ServiceWorker | undefined
    // Looks up the waiting worker when called: a newer update may have replaced the offered one, or another tab applied it.
    const apply = () => registration.waiting?.postMessage({ type:'activate' })
    const check = () => {
      const { waiting } = registration
      if (!waiting || !worker.controller || waiting === offered) return
      offered = waiting
      offer(apply)
    }
    const watch = () => registration.installing?.addEventListener('statechange', check)
    registration.addEventListener('updatefound', watch)
    watch() // an update found while the page was loading has already fired its event
    check()

    // An installed app resumes without navigating, so the browser never looks for updates by itself.
    let checked = Date.now()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now()-checked < 60*60*1000) return
      checked = Date.now()
      registration.update().catch(() => {})
    })
  } catch (error) {
    console.warn(error)
  }
}
