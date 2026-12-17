import type { Classification, Flag, SourceType } from './source-type.ts';

type Row = { type: SourceType; flag?: Flag };

// Design doc table 4.1: the 30 Crossref ids. The Source type column is our choice.
const crossref: Record<string, Row> = {
    'journal-article': { type: 'article-journal' },
    'book': { type: 'book' },
    'monograph': { type: 'book' },
    'edited-book': { type: 'book' },
    'reference-book': { type: 'book' },
    'book-chapter': { type: 'chapter' },
    'book-section': { type: 'chapter' },
    'book-part': { type: 'chapter', flag: 'part' },
    'reference-entry': { type: 'chapter', flag: 'reference-entry' },
    'proceedings-article': { type: 'paper-conference' },
    'proceedings': { type: 'book', flag: 'whole-volume' },
    'proceedings-series': { type: 'webpage', flag: 'container' },
    'report': { type: 'report' },
    'report-component': { type: 'report', flag: 'part' },
    'report-series': { type: 'webpage', flag: 'container' },
    'posted-content': { type: 'article-journal', flag: 'preprint' },
    'dissertation': { type: 'report', flag: 'thesis' },
    'standard': { type: 'report', flag: 'standard' },
    'peer-review': { type: 'webpage', flag: 'no-closer-type' },
    'dataset': { type: 'webpage', flag: 'dataset' },
    'database': { type: 'webpage', flag: 'database' },
    'journal': { type: 'webpage', flag: 'container' },
    'journal-issue': { type: 'webpage', flag: 'container' },
    'journal-volume': { type: 'webpage', flag: 'container' },
    'book-series': { type: 'webpage', flag: 'container' },
    'book-set': { type: 'webpage', flag: 'container' },
    'book-track': { type: 'webpage', flag: 'no-closer-type' },
    'component': { type: 'webpage', flag: 'no-closer-type' },
    'grant': { type: 'webpage', flag: 'no-closer-type' },
    'other': { type: 'webpage', flag: 'no-closer-type' },
};

const none: Row = { type: 'webpage', flag: 'no-closer-type' };

// Design doc table 4.2: the 34 DataCite resourceTypeGeneral values (schema 4.7).
const dataCite: Record<string, Row> = {
    Book: { type: 'book' },
    BookChapter: { type: 'chapter' },
    ConferencePaper: { type: 'paper-conference' },
    ConferenceProceeding: { type: 'book', flag: 'whole-volume' },
    JournalArticle: { type: 'article-journal' },
    Preprint: { type: 'article-journal', flag: 'preprint' },
    Report: { type: 'report' },
    Dissertation: { type: 'report', flag: 'thesis' },
    Standard: { type: 'report', flag: 'standard' },
    Dataset: { type: 'webpage', flag: 'dataset' },
    Software: { type: 'webpage', flag: 'software' },
    Text: { type: 'webpage', flag: 'ambiguous' },
    Journal: { type: 'webpage', flag: 'container' },
    Poster: { type: 'webpage', flag: 'poster' },
    Presentation: { type: 'webpage', flag: 'presentation' },
    PeerReview: none, DataPaper: none, ComputationalNotebook: none, Image: none, Sound: none,
    Audiovisual: none, Event: none, InteractiveResource: none, Collection: none, Instrument: none,
    Model: none, OutputManagementPlan: none, PhysicalObject: none, Project: none, Service: none,
    StudyRegistration: none, Workflow: none, Award: none, Other: none,
};

const sourceTypes: readonly string[] = ['article-journal', 'book', 'chapter', 'paper-conference', 'report', 'article-newspaper', 'webpage'];

// Object.hasOwn: an id like 'constructor' must not find Object.prototype's own property.
function look(table: Record<string, Row>, id: string): Classification {
    const row = Object.hasOwn(table, id) ? table[id] : undefined;
    if (!row) return { type: 'webpage', level: 'high', flag: 'unknown-type' };
    return row.flag ? { type: row.type, level: 'high', flag: row.flag } : { type: row.type, level: 'high' };
}

export const typeFromCrossref = (id: string): Classification => look(crossref, id);

// Decided by resourceTypeGeneral, never by the CSL type DataCite returns (it is lossy).
export const typeFromDataCite = (resourceTypeGeneral: string): Classification => look(dataCite, resourceTypeGeneral);

// R2: another registry (mEDRA, JaLC...). Trust its CSL type only if it is one of our seven.
export function typeFromOtherRegistry(cslType: string): Classification {
    return sourceTypes.includes(cslType)
        ? { type: cslType as SourceType, level: 'high' }
        : { type: 'webpage', level: 'high', flag: 'unknown-type' };
}
