import type { PageTags } from '../lookup/page-tags.ts';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : [v]);

// A value is a string, or an object with a string `value` (schema.org PropertyValue).
function textOf(v: unknown): string[] {
    if (typeof v === 'string') return [v];
    if (isObj(v) && typeof v.value === 'string') return [v.value];
    return [];
}

// The items of one JSON-LD block: the top level, each @graph element, and the mainEntity object(s)
// of each of those (one level only, no recursion).
function itemsOf(block: unknown): Obj[] {
    const items: Obj[] = [];
    for (const top of asList(block)) {
        if (!isObj(top)) continue;
        items.push(top, ...(Array.isArray(top['@graph']) ? top['@graph'] : []).filter(isObj));
    }
    const main = items.flatMap((item) => asList(item.mainEntity).filter(isObj));
    return [...items, ...main];
}

// Turns the raw <meta> pairs and JSON-LD text the Worker read into PageTags.
export function collectTags(metas: [name: string, content: string][], jsonLd: string[]): PageTags {
    const meta: Record<string, string[]> = {};
    for (const [rawName, rawContent] of metas) {
        const name = rawName.trim().toLowerCase();
        const content = rawContent.trim();
        if (name === '' || content === '') continue;
        // hasOwn so a tag named "constructor" is not mistaken for a built-in.
        if (!Object.hasOwn(meta, name)) meta[name] = [];
        (meta[name] as string[]).push(content);
    }

    const schemaTypes: string[] = [];
    const schemaIds: string[] = [];
    for (const text of jsonLd) {
        let block: unknown;
        try {
            block = JSON.parse(text);
        } catch {
            continue;
        }
        for (const item of itemsOf(block)) {
            schemaTypes.push(...asList(item['@type']).filter((t): t is string => typeof t === 'string'));
            // Only these three properties are read. We never look inside isPartOf, author, publisher and
            // so on: R5 says isPartOf names the container and never sets the type, and a chapter page's
            // isPartOf book carries the book's ISBN, which would wrongly start the ISBN route.
            for (const key of ['identifier', 'sameAs', 'isbn']) {
                for (const v of asList(item[key])) schemaIds.push(...textOf(v));
            }
        }
    }
    return { meta, schemaTypes, schemaIds };
}
