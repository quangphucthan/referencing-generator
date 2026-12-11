import { readInput } from './read-input.ts';
import type { Input } from './read-input.ts';
import { typeFromTags, typeFromSignals } from './page-tags.ts';
import type { PageTags } from './page-tags.ts';
import { lookupDoi } from './doi-lookup.ts';
import { lookupIsbn } from './isbn-lookup.ts';
import { isBookSite, isbnFromUrl } from './book-site.ts';
import { LOOKUP_TIMEOUT_MS } from './source-type.ts';
import type { Failure, LookupResult, SourceType } from './source-type.ts';

// What the screen needs: how the text was read, the answer (if there is one yet), and,
// when a DOI record and the page's own tags disagree, the type the page suggested (R3).
// No `result` for a PDF, refused input or a title: the first two have no answer, the title Lookup comes later.
// `record` says which lookup produced the result: a DOI record or an ISBN record. It is absent for a
// result read from the page's tags, a book-site fallback, or a Worker failure.
export type Outcome = { input: Input; result?: LookupResult; conflictWith?: SourceType; record?: 'doi' | 'isbn' };

// A book site is a book even when we can't read its page (design doc section 2: by the host name only).
const bookWithGaps: LookupResult = { type: 'book', level: 'medium', flag: 'details-missing' };

// Is this value the shape the Worker promises: { meta: {...}, schemaTypes: [...], schemaIds: [...] }?
function isPageTags(value: unknown): value is PageTags {
    if (typeof value !== 'object' || value === null) return false;
    const v = value as Record<string, unknown>;
    return typeof v.meta === 'object' && v.meta !== null && Array.isArray(v.schemaTypes) && Array.isArray(v.schemaIds);
}

// Asks our Worker to read the page. Gives the page's tags, or a failure.
async function askWorker(url: string): Promise<{ tags: PageTags } | { failure: Failure }> {
    try {
        // Relative address on purpose: the site and the Worker live on the same origin.
        // The extra 2 seconds let the Worker's own 8-second limit answer first.
        const response = await fetch('/api/read?url=' + encodeURIComponent(url), { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS + 2000) });
        if (response.status !== 200) return { failure: 'unavailable' };
        const body: unknown = await response.json().catch(() => undefined);
        if (typeof body === 'object' && body !== null && 'failure' in body) return body as { failure: Failure };
        const tags = (body as { tags?: unknown } | undefined)?.tags;
        return isPageTags(tags) ? { tags } : { failure: 'unavailable' };
    } catch (error) {
        // AbortSignal.timeout() makes fetch throw an error named TimeoutError.
        return { failure: error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'unavailable' };
    }
}

async function classifyUrl(url: string): Promise<Pick<Outcome, 'result' | 'conflictWith' | 'record'>> {
    const bookSite = isBookSite(url);

    // a. A book-site address that already holds an ISBN needs no page reading.
    if (bookSite) {
        const isbn = isbnFromUrl(url);
        if (isbn) return { result: await lookupIsbn(isbn), record: 'isbn' };
    }

    // b. Read the page. If we can't, a book site is still a book; anything else gets the failure.
    const page = await askWorker(url);
    if ('failure' in page) return { result: bookSite ? bookWithGaps : page };

    // c. The page holds a DOI or an ISBN: look it up, because the record beats the tags.
    const found = typeFromTags(page.tags);
    if ('route' in found) {
        if (found.route === 'isbn') return { result: await lookupIsbn(found.isbn), record: 'isbn' };

        const result = await lookupDoi(found.doi);
        // R3: the DOI wins, but say so when the page's own, fairly sure type differs.
        // Generic or fallback page signals (low) never count as a disagreement.
        if (!('failure' in result)) {
            const own = typeFromSignals(page.tags);
            if (own.level === 'medium' && own.type !== result.type) return { result, conflictWith: own.type, record: 'doi' };
        }
        return { result, record: 'doi' };
    }

    // d. No DOI or ISBN. A book site is a book with gaps, whatever its tags say.
    return { result: bookSite ? bookWithGaps : found };
}

export async function classify(text: string): Promise<Outcome> {
    const input = readInput(text);
    switch (input.kind) {
        case 'doi':
            return { input, result: await lookupDoi(input.doi), record: 'doi' };
        case 'isbn':
            return { input, result: await lookupIsbn(input.isbn), record: 'isbn' };
        case 'url':
            return { input, ...(await classifyUrl(input.url)) };
        default:
            return { input };
    }
}
