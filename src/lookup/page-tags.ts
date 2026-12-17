import { findDoi } from './read-input.ts';
import { parseIsbn } from './isbn.ts';
import type { Classification, SourceType, Flag } from './source-type.ts';

// meta keys are lower-cased tag names. schemaTypes and schemaIds come from flattened JSON-LD.
export type PageTags = { meta: Record<string, string[]>; schemaTypes: string[]; schemaIds: string[] };
export type TagsResult = Classification | { route: 'doi'; doi: string } | { route: 'isbn'; isbn: string };

type Signal = { type: SourceType; flag?: Flag };

// Only tags with a non-empty value count.
const values = (tags: PageTags, name: string) => (tags.meta[name] ?? []).map((v) => v.trim()).filter((v) => v !== '');

const make = (s: Signal, level: 'medium' | 'low'): Classification => (s.flag ? { type: s.type, level, flag: s.flag } : { type: s.type, level });
const twoKinds: Classification = { type: 'webpage', level: 'low', flag: 'two-kinds' };

// R4, design doc table 4.3. The weak tags (report number, issn, series title, title) decide nothing.
const highwire: Record<string, Signal> = {
    citation_journal_title: { type: 'article-journal' },
    citation_conference_title: { type: 'paper-conference' },
    citation_conference: { type: 'paper-conference' },
    citation_technical_report_institution: { type: 'report' },
    citation_dissertation_institution: { type: 'report', flag: 'thesis' },
    citation_book_title: { type: 'chapter' },
    citation_inbook_title: { type: 'chapter' },
};

// Both these lists are ordered: the first match wins within one tag value.
const schemaSpecific: [suffix: string, signal: Signal][] = [
    ['NewsArticle', { type: 'article-newspaper' }], // also subtypes such as ReportageNewsArticle (our choice)
    ['ScholarlyArticle', { type: 'article-journal' }],
];
const schemaExact: Record<string, Signal> = {
    Report: { type: 'report' },
    Book: { type: 'book' },
    Chapter: { type: 'chapter' },
    Thesis: { type: 'report', flag: 'thesis' },
    Dataset: { type: 'webpage', flag: 'dataset' },
};
const dcSpecific: Record<string, Signal> = {
    dataset: { type: 'webpage', flag: 'dataset' },
    software: { type: 'webpage', flag: 'software' },
};
// R9: no closer type. Generic, not specific (see the comment in step 5).
const dcGeneric = ['collection', 'service', 'interactiveresource', 'event', 'image', 'movingimage', 'physicalobject', 'sound', 'stillimage'];
const schemaGeneric = ['Article', 'BlogPosting', 'WebPage'];

const lastPart = (t: string) => t.slice(Math.max(t.lastIndexOf('/'), t.lastIndexOf('#')) + 1);

function schemaSignal(name: string): Signal | undefined {
    for (const [suffix, signal] of schemaSpecific) if (name.endsWith(suffix)) return signal;
    return Object.hasOwn(schemaExact, name) ? schemaExact[name] : undefined;
}

export function typeFromTags(tags: PageTags): TagsResult {
    // 1. A DOI anywhere beats everything (R1, R3).
    for (const v of [...values(tags, 'citation_doi'), ...values(tags, 'dc.identifier'), ...values(tags, 'dcterms:identifier'), ...tags.schemaIds]) {
        const doi = findDoi(v);
        if (doi) return { route: 'doi', doi };
    }

    // 2. A valid ISBN starts the ISBN route (R8).
    for (const v of [...values(tags, 'citation_isbn'), ...values(tags, 'book:isbn'), ...tags.schemaIds]) {
        const isbn = parseIsbn(v);
        if (isbn) return { route: 'isbn', isbn };
    }

    return typeFromSignals(tags);
}

// Steps 3-6 only: what the page's own tags say, ignoring any DOI or ISBN in them.
// Why it is separate: when a DOI record and the page disagree (R3), classify needs the page's own type to compare.
export function typeFromSignals(tags: PageTags): Classification {
    // 3. Highwire strong tags (R4). Two different Source types: R10.
    const strong = Object.keys(highwire).filter((name) => values(tags, name).length > 0).map((name) => highwire[name] as Signal);
    if (strong.length > 0) {
        const first = strong[0] as Signal;
        return strong.every((s) => s.type === first.type) ? make(first, 'medium') : twoKinds;
    }

    // 4. Specific signals, in order: schema types in array order, then og:type=book, then dc.type.
    const specific: Signal[] = [];
    for (const t of tags.schemaTypes) {
        const s = schemaSignal(lastPart(t));
        if (s) specific.push(s);
    }
    const ogType = values(tags, 'og:type').map((v) => v.toLowerCase());
    if (ogType.includes('book')) specific.push({ type: 'book' });
    for (const v of values(tags, 'dc.type').map((x) => x.toLowerCase())) {
        if (Object.hasOwn(dcSpecific, v)) specific.push(dcSpecific[v] as Signal);
    }
    if (specific.length > 0) {
        const first = specific[0] as Signal;
        return specific.every((s) => s.type === first.type) ? make(first, 'medium') : twoKinds;
    }

    // 5. Generic signals decide only when nothing specific does. Our choice, not in the doc:
    // real news pages put WebPage and NewsArticle side by side in one JSON-LD @graph, and many
    // use og:type=website. Counting those as a second kind would trip R10 on ordinary news pages.
    const generic =
        tags.schemaTypes.some((t) => schemaGeneric.includes(lastPart(t))) ||
        ogType.some((v) => v === 'website' || v === 'profile' || v === 'payment.link' || v.startsWith('music.') || v.startsWith('video.') || v.includes(':')) ||
        values(tags, 'dc.type').some((v) => dcGeneric.includes(v.toLowerCase()));
    if (generic) return { type: 'webpage', level: 'low' };

    // 6. Nothing decides: og:type=article alone, DC.type Text, free text, unknown types, empty tags.
    return { type: 'webpage', level: 'fallback', flag: 'fallback' };
}
