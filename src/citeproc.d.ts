// citeproc ships no types, so this declares only the calls engine.ts uses

declare module 'citeproc' {
    export interface Sys {
        retrieveLocale(lang: string): string;
        retrieveItem(id: string): unknown;
    }
    export class Engine {
        constructor(sys: Sys, style: string, lang: string);
        setOutputFormat(format: 'text' | 'html'): void;
        updateItems(ids: string[]): void;
        // meta.entry_ids is one array of ids per entry, in reference-list order.
        makeBibliography(): [{ entry_ids: string[][] }, string[]];
    }
    const CSL: { Engine: typeof Engine };
    export default CSL;
}
