// The Details of a Source, and which of them a style needs.

// Named as in CSL. `issued` is the year, `number` the article number, and for a journal article
// `publisher` is the website name (no style prints a journal's publisher).
export type DetailName =
    | 'author' | 'issued' | 'title' | 'container-title' | 'volume' | 'issue' | 'page' | 'number'
    | 'DOI' | 'publisher' | 'URL' | 'accessed';

// Each detail is the text its field shows. A detail the source doesn't have has no key, or is ''.
export type Details = Partial<Record<DetailName, string>>;

// One detail, or a group where any one of them is enough: ['page', 'number'].
export type RequiredDetail = DetailName | DetailName[];

export type Needs = {
    required: RequiredDetail[]; // in the order the style prints them, because gaps are numbered in this order
    usedWhenPresent: DetailName[]; // printed when the source has it, never missing
    notRequiredWhen: Partial<Record<DetailName, DetailName>>; // URL: 'DOI' means no URL is needed when there is a DOI
    statedAbsence: Partial<Record<DetailName, string>>; // what the style prints when the detail is absent, so it is not missing
};

// RMIT Harvard (Easy Cite), a journal article read online. From RMIT's own guide, read 2026-11-27.
export const RMIT_ARTICLE: Needs = {
    required: ['author', 'issued', 'title', 'container-title', 'volume', ['page', 'number'], 'publisher', 'accessed', 'URL'],
    usedWhenPresent: ['issue', 'DOI'],
    notRequiredWhen: { publisher: 'DOI', URL: 'DOI', accessed: 'DOI' },
    statedAbsence: { issued: 'n.d.' },
};
