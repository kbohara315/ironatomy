// Fills in the Install section of the settings dialog where the browser can install the app.
interface InstallPromptEvent extends Event { prompt(): Promise<unknown> } // Chromium only, so missing from the DOM types

export function initInstall(): void {
  if (matchMedia('(display-mode: standalone)').matches) return
  const section = document.querySelector<HTMLElement>('#install')!, button = section.querySelector<HTMLButtonElement>('#install-button')!
  const show = (text: string) => { section.querySelector('#install-text')!.textContent = text; section.hidden = false }
  const { userAgent, maxTouchPoints } = navigator
  // An iPad calls itself a Mac. Other iPhone browsers and in-app views leave out Version/.
  if (/iPhone|iPad|iPod/.test(userAgent) || /Macintosh/.test(userAgent) && maxTouchPoints > 1) {
    if (!/Version\/.*Safari/.test(userAgent)) return
    button.hidden = true
    // The Home Screen app has its own storage, so a plan made in Safari has to be carried over.
    return show('Open the Share menu, then choose Add to Home Screen. Safari deletes a site’s data after 7 days of Safari use without a visit. The installed app keeps it, but starts empty: save a backup here first and restore it there.')
  }
  let offer: InstallPromptEvent | undefined
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault() // no banner over the body; the offer waits here
    offer = event as InstallPromptEvent
    show('Open Ironatomy from your home screen or app list, in its own window. Your plan and workouts come along.')
  })
  addEventListener('appinstalled', () => { section.hidden = true })
  button.onclick = async () => {
    const used = offer
    await used?.prompt().catch(console.warn)
    if (offer === used) section.hidden = true // an offer works once; after a no, the browser may send a new one
  }
}
