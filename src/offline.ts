// Registers the service worker and reports a waiting update.
// offer(apply) is called when a new version is ready; apply() activates it, after which every open tab reloads once.
// images() lists the picture addresses on screen, to be saved once the worker controls the page.
export declare function startOffline(options: { offer(apply: () => void): void; images(): string[] }): Promise<void>
