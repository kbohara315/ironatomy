// Keyboard shortcuts for the whole page.
export interface KeyActions { toggle(): void; step(direction: 1 | -1): void; view(name: 'front' | 'side' | 'back'): void; search(): void }
export declare function bindKeys(actions: KeyActions): void
