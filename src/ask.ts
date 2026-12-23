// A small yes-or-no dialog in the app's own style. Resolves false when dismissed.
export declare function ask(question: { title: string; text: string; yes: string; no: string }): Promise<boolean>
