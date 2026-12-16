import CSL from 'citeproc';

// A CSL-JSON item. Only `id` is needed by the engine; citeproc reads the rest.
export interface CslItem {
    id: string;
    type: string;
    [field: string]: unknown;
}

export interface Entry {
    id: string;
    text: string;
    html: string;
}

// Build one engine per style and reuse it: building takes about 0.5 s, rendering milliseconds.
// This file reads no files, so it also runs in the browser: the XML arrives as strings.
// `locales` maps a locale code to its XML. citeproc always asks for 'en-US' as well as the
// style's own locale, and falls back to it for any term the style's locale lacks, so pass both.
export function createEngine(styleXml: string, locales: Record<string, string>) {
    // citeproc fetches items through sys.retrieveItem, so the current items live in a Map.
    // Each render replaces it, so a later call never sees items from an earlier one.
    let items = new Map<string, CslItem>();
    const sys = {
        retrieveLocale: (lang: string) => locales[lang] ?? locales['en-US'] ?? '',
        retrieveItem: (id: string) => items.get(id),
    };
    const lang = styleXml.match(/default-locale="([^"]+)"/)?.[1] ?? 'en-US';
    const engine = new CSL.Engine(sys, styleXml, lang);

    return {
        renderBibliography(newItems: CslItem[]): Entry[] {
            items = new Map(newItems.map((item) => [item.id, item]));
            // citeproc remembers an item by its id, so without this an edited item would keep its old text.
            engine.updateItems([]);
            engine.updateItems(newItems.map((item) => item.id));
            engine.setOutputFormat('text');
            const [meta, text] = engine.makeBibliography();
            engine.setOutputFormat('html');
            const [, html] = engine.makeBibliography();
            return meta.entry_ids.map(([id], i) => ({
                id,
                text: (text[i] ?? '').trim(),
                html: (html[i] ?? '').trim(),
            }));
        },
    };
}

export type RenderEngine = ReturnType<typeof createEngine>;
