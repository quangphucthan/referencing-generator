// Asks a lookup service for a record, and reads it safely: any part can be missing or of the wrong kind.
import { LOOKUP_TIMEOUT_MS } from './source-type.ts';
import type { Failure } from './source-type.ts';

// One request. Gives back the status and the JSON body (undefined if the body is not JSON),
// or a Failure. A 429 is "busy" for every service, so it is handled here once.
export async function get(url: string, headers?: Record<string, string>): Promise<{ status: number; body: unknown } | { failure: Failure }> {
    try {
        const response = await fetch(url, { headers, signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
        if (response.status === 429) return { failure: 'busy' };
        const body: unknown = await response.json().catch(() => undefined);
        return { status: response.status, body };
    } catch (error) {
        // AbortSignal.timeout() makes fetch throw an error named TimeoutError.
        return { failure: error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'unavailable' };
    }
}

// Reads body.a.b.c without crashing when a part is missing: gives undefined instead.
export function dig(value: unknown, ...keys: (string | number)[]): unknown {
    for (const key of keys) {
        if (typeof value !== 'object' || value === null) return undefined;
        value = (value as Record<string | number, unknown>)[key];
    }
    return value;
}

// Crossref titles carry markup and entities (research.md). Gives clean text, or undefined when
// the value is not text or nothing is left. The order matters: tags first, so that a "<" we
// decode afterwards is not taken for a tag. "&amp;" goes last so "&amp;lt;" stays "&lt;".
// A tag starts with a letter straight after the "<", so "p < 0.05" is left alone.
// ponytail: dropping tags loses italics inside a title. Keep them if the engine needs them.
export function clean(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const text = value
        .replace(/<\/?[a-z][^<>]*>/gi, '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
    return text === '' ? undefined : text;
}

// The subtitle is a separate field. Add it unless the title already holds it.
export function fullTitle(title: string, subtitle: string | undefined): string {
    return subtitle !== undefined && !title.toLowerCase().includes(subtitle.toLowerCase()) ? `${title}: ${subtitle}` : title;
}

// doi.org sends a string, Crossref's API sends an array of strings, and a year or a volume can be a number.
// Gives clean text, or undefined.
export function firstText(value: unknown): string | undefined {
    const item = Array.isArray(value) ? value[0] : value;
    return clean(typeof item === 'number' ? String(item) : item);
}

// One author as the Authors field writes it: "Family, Given" or "Family, Given, Suffix". An organisation is
// its name alone, in double quotes when it has a comma or semicolon so the names can be read back.
// The name is in `family` (people, and DataCite organisations), `name` (Crossref) or `literal` (CSL).
function authorText(author: unknown): string | undefined {
    const family = clean(dig(author, 'family')) ?? clean(dig(author, 'name')) ?? clean(dig(author, 'literal'));
    if (family === undefined) return undefined;
    // A family name with a comma or semicolon is quoted, so it is read back as one name.
    const name = /[,;]/.test(family) ? `"${family}"` : family;
    const given = clean(dig(author, 'given'));
    if (given === undefined) return name;
    const suffix = clean(dig(author, 'suffix'));
    return suffix === undefined ? `${name}, ${given}` : `${name}, ${given}, ${suffix}`;
}

// A list of people and organisations as the Authors field writes them: "Nguyen, Thi Lan; The Fictional Group".
// Gives undefined when there is no list, or no name in it.
export function namesText(list: unknown): string | undefined {
    const names = Array.isArray(list) ? list.map(authorText).filter((name) => name !== undefined) : [];
    return names.length > 0 ? names.join('; ') : undefined;
}
