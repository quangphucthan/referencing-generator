import type { Details } from '../details/details.ts';

// The seven Source types, named by their CSL type (design doc table 4.7 is the identity).
// The APA conference-paper exception is a render-time rule, so it is not here.
export type SourceType = 'article-journal' | 'book' | 'chapter' | 'paper-conference' | 'report' | 'article-newspaper' | 'webpage';

// What the app says it was unsure about or had to stretch. Omitted when there is nothing to say.
export type Flag =
    | 'preprint' | 'thesis' | 'standard' | 'dataset' | 'database' | 'software'
    | 'container' | 'whole-volume' | 'reference-entry' | 'part' | 'ambiguous'
    | 'poster' | 'presentation' | 'no-closer-type' | 'unknown-type' | 'two-kinds' | 'fallback'
    | 'details-missing';

// high = DOI or ISBN record, medium = strong tag or specific type, low = weak clue,
// fallback = could not tell (design doc section 5).
export type Level = 'high' | 'medium' | 'low' | 'fallback';

export type Classification = { type: SourceType; level: Level; flag?: Flag };

// Why a lookup gave no answer (design doc section 6). The wording comes later, with the screen.
// not-found: no such DOI. busy: HTTP 429. timeout: no answer in time. unavailable: anything else.
// Reading a web page adds: too-many-redirects (more than 5), and blocked (an answer we can't use).
export type Failure = 'not-found' | 'busy' | 'timeout' | 'unavailable' | 'too-many-redirects' | 'blocked';
// `details` is what a DOI record says about a journal article, a chapter, a conference paper or a report, or an ISBN record about a book, for the Review screen.
export type LookupResult = (Classification & { details?: Details }) | { failure: Failure };

// Stop waiting for a lookup service after about 8 seconds (design doc section 6).
export const LOOKUP_TIMEOUT_MS = 8000;

// One work found by a title search. Only `title` and `result` are always known; a missing detail is
// left out, never guessed.
export type Match = {
    title: string; // with its subtitle
    result: Classification;
    author?: string; // the first author only, to help the user recognise the work
    year?: number; // for a book, the year it was first published, not the year of the user's edition
    container?: string; // the journal or book it is in
    doi?: string; // articles and other works
    editions?: number; // books: how many editions Open Library lists
};
export type SearchResult = Match[] | { failure: Failure };
