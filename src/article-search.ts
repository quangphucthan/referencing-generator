import { clean, dig, fullTitle, get } from './doi-lookup.ts';
import { typeFromCrossref } from './doi-type.ts';
import type { Match, SearchResult } from './source-type.ts';

// Crossref sends back only the details we use.
const FIELDS = 'DOI,type,title,subtitle,author,issued,container-title';

// For comparing titles only: no case, no accents, no punctuation. "Café: A Study" and "cafe a study" are equal.
// \p{M} is any accent mark (after normalize('NFD') has split it from its letter); \p{L} and \p{N} are letters and digits.
export function plain(text: string): string {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Searches Crossref for articles and other works by title. Gives up to 5 matches: those whose
// title equals the typed one first, then Crossref's own order.
export async function searchArticles(title: string): Promise<SearchResult> {
    const response = await get(`https://api.crossref.org/works?query.title=${encodeURIComponent(title)}&rows=20&select=${FIELDS}`);
    if ('failure' in response) return response;

    const items = dig(response.body, 'message', 'items');
    if (response.status !== 200 || !Array.isArray(items)) return { failure: 'unavailable' };

    const typed = plain(title);
    const exact: Match[] = [];
    const others: Match[] = [];

    for (const item of items) {
        const name = clean(dig(item, 'title', 0));
        const doi = dig(item, 'DOI'); // never cleaned: older DOIs really contain < and >
        const type = dig(item, 'type');
        if (name === undefined || typeof doi !== 'string' || typeof type !== 'string') continue;

        const full = fullTitle(name, clean(dig(item, 'subtitle', 0)));

        // An organisation has `name` instead of `family`.
        const author = clean(dig(item, 'author', 0, 'family')) ?? clean(dig(item, 'author', 0, 'name'));
        const year = dig(item, 'issued', 'date-parts', 0, 0);
        const container = clean(dig(item, 'container-title', 0));

        // The spreads add a key only when there is a value, so no key is ever undefined.
        const match: Match = {
            title: full,
            result: typeFromCrossref(type),
            ...(author !== undefined && { author }),
            ...(typeof year === 'number' && { year }),
            ...(container !== undefined && { container }),
            doi,
        };
        (plain(name) === typed || plain(full) === typed ? exact : others).push(match);
    }
    return [...exact, ...others].slice(0, 5);
}
