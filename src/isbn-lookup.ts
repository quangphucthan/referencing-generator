import { LOOKUP_TIMEOUT_MS } from './source-type.ts';
import type { LookupResult } from './source-type.ts';

// Asks Open Library about an ISBN and turns its answer into a result.
// The ISBN has already passed parseIsbn, so it is clean (digits, maybe a final X).

export async function lookupIsbn(isbn: string): Promise<LookupResult> {
    const url = `https://openlibrary.org/isbn/${isbn}.json`;

    let response: Response;
    try {
        response = await fetch(url, { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
    }
    catch (e) {
        if (e instanceof Error && e.name === 'TimeoutError') return { failure: 'timeout' };
        return { failure: 'unavailable' };
    }

    if (response.status === 429) return { failure: 'busy' };
    if (response.status === 404) return { type: 'book', level: 'medium', flag: 'details-missing' };
    if (response.status !== 200) return { failure: 'unavailable' };

    const body = await response.json().catch(() => undefined);
    if (typeof body !== 'object' || body === null) return { failure: 'unavailable' };
    return { type: 'book', level: 'high' };
}