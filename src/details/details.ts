// The Details of a Source, and which of them a style needs.
import type { SourceType } from '../lookup/source-type.ts';

// Named as in CSL. `issued` is the year, `number` the article number. `publisher` is a journal
// article's website name (no style prints a journal's publisher), and a book's or chapter's publisher.
// `event-title` is a conference paper's conference name, `event-place` its city and `source` the database name.
// For a report, `number` is the report number, `publisher` the website's name (or the government agency, for a
// government report) and `publisher-place` the government's name.
export type DetailName =
    | 'author' | 'issued' | 'title' | 'container-title' | 'volume' | 'issue' | 'page' | 'number'
    | 'DOI' | 'publisher' | 'URL' | 'accessed' | 'edition' | 'publisher-place' | 'editor'
    | 'event-title' | 'event-place' | 'source';

// Each detail is the text its field shows. A detail the source doesn't have has no key, or is ''.
export type Details = Partial<Record<DetailName, string>>;

// One detail, or a group where any one of them is enough: ['page', 'number'].
export type RequiredDetail = DetailName | DetailName[];

export type Needs = {
    type: SourceType; // decides how the style lays the reference out
    fields: DetailName[]; // every detail the style uses for this type, in the order Review shows them
    required: RequiredDetail[]; // in the order the style prints them, because gaps are numbered in this order
    notRequiredWhen: Partial<Record<DetailName, DetailName>>; // URL: 'DOI' means no URL is needed when there is a DOI
    statedAbsence: Partial<Record<DetailName, string>>; // what the style prints when the detail is absent, so it is not missing
};

// RMIT Harvard (Easy Cite), a journal article read online. From RMIT's own guide, read 2026-11-27.
export const RMIT_ARTICLE: Needs = {
    type: 'article-journal',
    // The last three are only needed when the article has no DOI. They run in the order RMIT prints them,
    // so the Gap numbers go left to right along the reference.
    fields: ['author', 'issued', 'title', 'container-title', 'volume', 'issue', 'page', 'number', 'DOI', 'publisher', 'accessed', 'URL'],
    required: ['author', 'issued', 'title', 'container-title', 'volume', ['page', 'number'], 'publisher', 'accessed', 'URL'],
    notRequiredWhen: { publisher: 'DOI', URL: 'DOI', accessed: 'DOI' },
    statedAbsence: { issued: 'n.d.' },
};

// RMIT Harvard, a book. Its "n.d." is by analogy with the journal article, because RMIT's book section doesn't print it.
export const RMIT_BOOK: Needs = {
    type: 'book',
    fields: ['author', 'issued', 'title', 'edition', 'publisher', 'publisher-place', 'DOI'],
    required: ['author', 'issued', 'title', 'publisher', 'publisher-place'],
    notRequiredWhen: { 'publisher-place': 'DOI' },
    statedAbsence: { issued: 'n.d.' },
};

// RMIT Harvard, a chapter in an edited book. From RMIT's own guide, read 2026-11-27. It has no pages,
// because RMIT's chapter rule has none. Its "n.d." is by analogy, as for a book.
export const RMIT_CHAPTER: Needs = {
    type: 'chapter',
    fields: ['author', 'issued', 'title', 'editor', 'container-title', 'edition', 'publisher', 'publisher-place', 'DOI'],
    required: ['author', 'issued', 'title', 'editor', 'container-title', 'publisher', 'publisher-place'],
    notRequiredWhen: { 'publisher-place': 'DOI' },
    statedAbsence: { issued: 'n.d.' },
};

// RMIT Harvard, a conference paper from a library database. From RMIT's guide, "Published conference paper from
// a Library database", read 2026-12-18. No "n.d." and no DOI, because RMIT's conference rules have neither:
// a missing conference date is a Gap.
export const RMIT_CONFERENCE: Needs = {
    type: 'paper-conference',
    fields: ['author', 'issued', 'title', 'event-title', 'event-place', 'accessed', 'source'],
    required: ['author', 'issued', 'title', 'event-title', 'event-place', 'accessed', 'source'],
    notRequiredWhen: {},
    statedAbsence: {},
};

// RMIT Harvard, a report on an organisation's website. From RMIT's own guide, read 2026-12-20. "n.d." is RMIT's
// general rule for the reference list. `publisher-place` has a field but is not required here: it is only for a
// government report, so the page hides it until the user says the report is one.
export const RMIT_REPORT: Needs = {
    type: 'report',
    fields: ['author', 'issued', 'title', 'number', 'publisher', 'publisher-place', 'accessed', 'URL'],
    required: ['author', 'issued', 'title', 'publisher', 'accessed', 'URL'],
    notRequiredWhen: {},
    statedAbsence: { issued: 'n.d.' },
};

// RMIT Harvard, a government report: the same, with the government's name needed after the agency.
export const RMIT_GOVERNMENT_REPORT: Needs = {
    ...RMIT_REPORT,
    required: ['author', 'issued', 'title', 'publisher', 'publisher-place', 'accessed', 'URL'],
};

// Each source type that Review opens, with its list. A list's `type` equals its key (a test checks it).
export const RMIT_NEEDS: Partial<Record<SourceType, Needs>> = {
    'article-journal': RMIT_ARTICLE,
    book: RMIT_BOOK,
    chapter: RMIT_CHAPTER,
    'paper-conference': RMIT_CONFERENCE,
    report: RMIT_REPORT,
};
