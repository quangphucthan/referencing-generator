import { readInput } from './read-input.ts';
import type { Input } from './read-input.ts';
import { typeFromTags, typeFromSignals } from './page-tags.ts';
import type { PageTags } from './page-tags.ts';
import { lookupDoi } from './doi-lookup.ts';
import { lookupIsbn } from './isbn-lookup.ts';
import { isBookSite, isbnFromUrl } from './book-site.ts';
import { searchBooks } from './book-search.ts';
import { plain, searchArticles } from './article-search.ts';
import { LOOKUP_TIMEOUT_MS } from './source-type.ts';
import type { Failure, LookupResult, Match, SearchResult, SourceType } from './source-type.ts';

// What the screen needs: how the text was read, the answer (if there is one yet), and,
// when a DOI record and the page's own tags disagree, the type the page suggested (R3).
// No `result` for a PDF or refused input, which have no answer. A title has no `result` either: it has
// `matches`, the books and the articles found, and either group can be a failure. `chosen` is the match
// the user picked from them: the screen sets it, `classify` never does.
// `record` says which lookup produced the result: a DOI record or an ISBN record. It is absent for a
// result read from the page's tags, a book-site fallback, or a Worker failure.
export type Outcome = { input: Input; result?: LookupResult; conflictWith?: SourceType; record?: 'doi' | 'isbn'; matches?: { books: SearchResult; articles: SearchResult }; chosen?: Match };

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

// Open Library also searches subjects and descriptions, so it can offer books that have nothing to do with
// the title. A book stays when at least half the words match. We count against the shorter of the two titles,
// because the user may type a subtitle that Open Library lacks, or the other way round.
// ponytail: splits on spaces, so a Chinese or Japanese title must match whole. Use Intl.Segmenter if that matters.
function sharesWords(typed: string, book: Match): boolean {
    const typedWords = new Set(plain(typed).split(' '));
    const titleWords = new Set(plain(book.title).split(' '));
    const bookWords = new Set([...titleWords, ...plain(book.author ?? '').split(' ')]);
    const shared = [...typedWords].filter((word) => bookWords.has(word)).length;
    return shared >= Math.min(typedWords.size, titleWords.size) / 2;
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
        case 'title': {
            // Both searches start now and we wait for both. A search that fails comes back as
            // { failure }, so one failing never hides the other's matches.
            const [books, articles] = await Promise.all([searchBooks(input.title), searchArticles(input.title)]);
            return { input, matches: { books: Array.isArray(books) ? books.filter((book) => sharesWords(input.title, book)) : books, articles } };
        }
        default:
            return { input };
    }
}
