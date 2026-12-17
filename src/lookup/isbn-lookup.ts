import type { Details } from '../details/details.ts';
import { get, dig, clean, fullTitle } from './doi-lookup.ts';
import { readEdition } from '../details/edition.ts';
import type { LookupResult } from './source-type.ts';

// Asks Open Library about an ISBN and turns its answer into a result.
// The ISBN has already passed parseIsbn, so it is clean (digits, maybe a final X).

// "Jane Austen" becomes "Austen, Jane", and "George C. Clark Jr." becomes "Clark, George C., Jr.".
// A name with a comma, or of one word, is left as it came: it is an organisation or already turned round.
function turnRound(name: string): string {
    const withSuffix = /^(.+?),?\s+(Jr\.?|Sr\.?|II|III|IV)$/.exec(name);
    const base = withSuffix?.[1] ?? name;
    if (base.includes(',') || !base.includes(' ')) return name;
    const words = base.split(' ');
    const family = words.pop();
    return withSuffix ? `${family}, ${words.join(' ')}, ${withSuffix[2]}` : `${family}, ${words.join(' ')}`;
}

export async function lookupIsbn(isbn: string): Promise<LookupResult> {
    // The record has everything but the author names, which only the search gives. Both start at once.
    const [record, names] = await Promise.all([
        get(`https://openlibrary.org/isbn/${isbn}.json`),
        get(`https://openlibrary.org/search.json?q=isbn:${isbn}&fields=author_name&limit=1`),
    ]);

    // Only the record decides the result. A names request that fails just leaves the book with no author.
    if ('failure' in record) return record;
    if (record.status === 404) return { type: 'book', level: 'medium', flag: 'details-missing', details: {} };
    if (record.status !== 200) return { failure: 'unavailable' };
    if (typeof record.body !== 'object' || record.body === null) return { failure: 'unavailable' };

    const list = 'failure' in names || names.status !== 200 ? undefined : dig(names.body, 'docs', 0, 'author_name');
    const authors = Array.isArray(list) ? list.map(clean).filter((name) => name !== undefined).map(turnRound) : [];
    const title = clean(dig(record.body, 'title'));
    // The first year from 1400 to 2099 that is not part of a longer number.
    const issued = /(?<!\d)(1[4-9]\d\d|20\d\d)(?!\d)/.exec(clean(dig(record.body, 'publish_date')) ?? '')?.[1];
    const editionText = clean(dig(record.body, 'edition_name'));
    const edition = editionText === undefined ? undefined : readEdition(editionText);
    const publisher = clean(dig(record.body, 'publishers', 0));
    const place = clean(dig(record.body, 'publish_places', 0));

    // The spreads add a key only when there is a value. A first edition is not printed, so it is left out.
    const details: Details = {
        ...(authors.length > 0 && { author: authors.join('; ') }),
        ...(issued !== undefined && { issued }),
        ...(title !== undefined && { title: fullTitle(title, clean(dig(record.body, 'subtitle'))) }),
        ...(edition !== undefined && edition > 1 && { edition: String(edition) }),
        ...(publisher !== undefined && { publisher }),
        ...(place !== undefined && { 'publisher-place': place }),
    };
    return { type: 'book', level: 'high', details };
}
