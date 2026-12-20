// All the words the first screen shows live in this file. No DOM and no network: it turns an
// Outcome into plain text, so a test can check it and the owner can reword it in one place.
import type { Outcome } from '../lookup/classify.ts';
import type { DetailName } from '../details/details.ts';
import type { Classification, Failure, Flag, Match, SourceType } from '../lookup/source-type.ts';

export type Answer = {
    readAs?: string; // the "Read as ..." line; absent for refused input and empty input
    lines: string[]; // message paragraphs, in order
    tone: 'info' | 'failure'; // failure: check-coloured bar; info: ink bar
    fieldInvalid: boolean; // true only when the problem is the text typed
    heading?: string; // only for not-found
};

export const LOOKING_UP = 'Looking up…';

export const EMPTY_ANSWER: Answer = {
    lines: ['Paste or type a DOI, an ISBN, a web address or a title first.'],
    tone: 'failure',
    fieldInvalid: true,
};

export const ERROR_ANSWER: Answer = {
    lines: ['Something went wrong on our side. Your entry is kept. Try again.'],
    tone: 'failure',
    fieldInvalid: false,
};

// The words around the list of matches for a title. The screen draws them as they are.
export const LIST_HEADING = 'Which one is it?';
export const BOOKS_HEADING = 'Books';
export const ARTICLES_HEADING = 'Articles and other works';
export const NO_BOOKS = 'No books matched.';
export const NO_ARTICLES = 'No articles or other works matched.';
export const BOOKS_FAILED = 'We could not search for books. Try again in a minute.';
export const ARTICLES_FAILED = 'We could not search for articles and other works. Try again in a minute.';
export const NOT_HERE = 'Not here? Paste its DOI, ISBN or web address instead.';
export const BACK_BUTTON = 'Back to the matches';

// The Review view: the details of a journal article, a book, a chapter, a conference paper or a report in fields the user can correct.
export const STYLE_NAME = 'RMIT Harvard (Easy Cite)';
export const REVIEW_HEADING = 'Review details';
export const REVIEW_BUTTON = 'Review details';
export const REVIEW_PAGE_TITLE = 'Review details - Referencing Generator';
export const REVIEW_INTRO = 'Compare each detail with the source itself. Looked up means it came from the lookup, and the lookup can be wrong.';
export const GROUP_FILL_IN = 'Fill in or leave open';
export const GROUP_CHECK = 'Check these';
export const BACK_TO_FIND = 'Back to Find a source';
export const PREVIEW_HEADING = 'How it reads now';
export const PREVIEW_LOADING = 'Loading the RMIT Harvard rules…';
export const PREVIEW_FAILED = 'We could not show the reference. Your details are kept. Change any detail to try again.';
export const NO_YEAR_NOTE = 'RMIT Harvard writes n.d. when there is no year.';

export const LABELS: Record<DetailName, string> = {
    'author': 'Authors',
    'issued': 'Year',
    'title': 'Title',
    'container-title': 'Journal',
    'volume': 'Volume',
    'issue': 'Issue',
    'page': 'Pages',
    'number': 'Article number',
    'DOI': 'DOI',
    'publisher': 'Publisher',
    'URL': 'URL',
    'accessed': 'Date you accessed it',
    'edition': 'Edition',
    'publisher-place': 'Place of publication',
    'editor': 'Editors',
    'event-title': 'Conference name',
    'event-place': 'City',
    'source': 'Database name',
};

export const HINTS: Partial<Record<DetailName, string>> = {
    'author': 'Family name, a comma, then given names. Put a semicolon between authors, and double quotes round an organisation with a comma in its name.',
    'number': 'Some journals use one instead of pages, such as e1042. Only one of the two is needed.',
    'URL': 'The web address where you read the article.',
    'accessed': 'Day, month and year.',
    'edition': 'The number only, such as 2. RMIT Harvard leaves out a first edition.',
    'editor': 'Written like the authors: family name, a comma, then given names, with a semicolon between editors.',
    'publisher-place': 'The city. Not needed when there is a DOI.',
    'event-place': 'The city where it was held, such as Sharjah. A looked-up place is cut at its first comma, so check it.',
    'source': 'The library database you read it in, such as IEEE Xplore.',
};

// The tick box under Editors, and the tag Editors gets while it is ticked.
export const NO_EDITORS = 'This book has no editors';
export const NOT_APPLICABLE = 'Not applicable';

// The tick box under a report's website name.
export const GOVERNMENT_REPORT = 'This is a government report';

// Under a book's Authors while they are Suggested, in place of the organisation note.
export const SUGGESTED_NAMES_NOTE = 'Open Library does not say which part is the family name, so we took the last word of each name. Check them. If one is an organisation, type its name with no comma.';

// Words that differ for one source type. Anything not here comes from LABELS, GAP_WORDS and HINTS.
// A journal article's publisher is its website. A chapter's container-title is the book it is in, not a journal.
// A conference paper's issued is the date of the conference, not a year. A report's publisher is its website,
// or its agency when the box "This is a government report" is ticked, and its publisher-place is the government's name.
type WordsFor = Partial<Record<DetailName, string>>;
export type WordsType = SourceType | 'government-report';
type Words = { labels?: WordsFor; gaps?: WordsFor; hints?: WordsFor };

const REPORT_WORDS: Words = {
    labels: { number: 'Report number', publisher: 'Website name', 'publisher-place': 'Name of government' },
    gaps: { publisher: 'Site name', 'publisher-place': 'Government' },
    hints: {
        number: 'Only if the report states one, such as J5911.',
        publisher: 'RMIT uses the short name, such as AASW, when the organisation is also the author.',
        'publisher-place': 'Such as Australian Government.',
        URL: "The page the report is on. Use the PDF's own address only if it has no page.",
        author: `${HINTS.author} With no author, use the organisation responsible for the report.`,
    },
};

const TYPE_WORDS: Partial<Record<WordsType, Words>> = {
    'article-journal': { labels: { publisher: 'Website name' }, gaps: { publisher: 'Site name' } },
    chapter: { labels: { 'container-title': 'Book title' }, gaps: { 'container-title': 'Book title' } },
    'paper-conference': {
        labels: { issued: 'Conference date' },
        gaps: { issued: 'Conference date' },
        hints: { issued: 'Day, month and year it was held, such as 3-5 November 2020.' },
    },
    report: REPORT_WORDS,
    'government-report': {
        labels: { ...REPORT_WORDS.labels, publisher: 'Government agency' },
        gaps: { ...REPORT_WORDS.gaps, publisher: 'Agency' },
        hints: { ...REPORT_WORDS.hints, publisher: 'The agency that issued it, such as Tertiary Education Quality and Standards Agency (TEQSA).' },
    },
};

export function fieldLabel(name: DetailName, type: WordsType): string {
    return TYPE_WORDS[type]?.labels?.[name] ?? LABELS[name];
}

export function fieldHint(name: DetailName, type: WordsType): string | undefined {
    return TYPE_WORDS[type]?.hints?.[name] ?? HINTS[name];
}

// The small tag by a field. Missing wins. A field that is empty but not missing has no tag. Spaces and
// line breaks don't count when comparing with the looked-up text, but capitals do.
const squash = (text: string) => text.replace(/\s+/g, ' ').trim();
// `suggested` is for a detail the lookup only guessed at: it reads Suggested where it would read Looked up.
export function fieldTag(value: string, lookedUp: string | undefined, missing: boolean, suggested = false): string {
    if (missing) return 'Missing';
    if (squash(value) === '') return '';
    return lookedUp !== undefined && squash(value) === squash(lookedUp)
        ? (suggested ? 'Suggested' : 'Looked up') : 'Typed';
}

// The count above the fields.
export function missingLine(n: number): string {
    if (n === 0) return `Nothing is missing for ${STYLE_NAME}.`;
    return `${n} ${n === 1 ? 'detail' : 'details'} missing for ${STYLE_NAME}.`;
}

// What a Gap in the reference says, by the first detail of the missing entry. Details with no words here never show a Gap.
export const GAP_WORDS: Partial<Record<DetailName, string>> = {
    author: 'Authors',
    title: 'Title',
    'container-title': 'Journal',
    volume: 'Volume',
    page: 'Pages',
    publisher: 'Publisher',
    'publisher-place': 'Place',
    accessed: 'Day Month Year',
    URL: 'URL',
    editor: 'Editors',
    'event-title': 'Conference name',
    'event-place': 'City',
    source: 'Database name',
};

// A Gap's words by type are in TYPE_WORDS: "Site name" for an article's publisher, since RMIT prints "website" after it.
export function gapWords(name: DetailName, type: WordsType): string {
    return TYPE_WORDS[type]?.gaps?.[name] ?? GAP_WORDS[name] ?? name;
}

// The Gap's accessible name: n is its place in the list of missing details.
export function gapName(words: string, n: number): string {
    return `${words}. Missing detail ${n}. Go to the field.`;
}

// Names the Authors field read as organisations, so a person typed the wrong way round is noticed.
export function organisationNote(names: string[]): string {
    const read = names.length === 1 ? 'an organisation' : 'organisations';
    return `Read as ${read}: ${names.join('; ')}. For a person, put the family name first, then a comma.`;
}

export const COPY_BUTTON = 'Copy reference';
export const COPY_FAILED = 'We could not copy it. Select the reference and copy it yourself.';

// Says which words stand in the copy for the missing details, in the order of the Gaps.
export function copyCaveat(words: string[]): string {
    if (words.length === 0) return '';
    const list = new Intl.ListFormat('en-AU').format(words.map((word) => `[${word}]`));
    if (words.length === 1) return `The copy says ${list} where a detail is missing. Replace it before you use it.`;
    return `The copy says ${list} where details are missing. Replace them before you use it.`;
}

// What the status line says after a copy: n is the number of Gaps in what was copied.
export function copiedLine(n: number): string {
    const missing = n === 0 ? '' : `, with ${n} ${n === 1 ? 'detail' : 'details'} missing`;
    return `Copied${missing}. A plain text box will drop the italics.`;
}

// Source type names as they sit in a sentence, with "a" (they all take "a").
const TYPE_NAME: Record<SourceType, string> = {
    'article-journal': 'a journal article',
    'book': 'a book',
    'chapter': 'a chapter',
    'paper-conference': 'a conference paper',
    'report': 'a report',
    'article-newspaper': 'a news story',
    'webpage': 'a webpage',
};

const NEWS_NOTE = 'This is a news story. If the outlet has no daily or weekly newspaper, such as an online-only news site, change the type to Webpage.';
const REFUSED = 'We cannot read this kind of link. Paste a DOI, an ISBN, a web address that starts with https://, or a title.';
const FALLBACK = 'We could not tell what kind of source this is, so we read it as a webpage. Change the type if it is wrong.';

// One note per flag. `type` is the type we chose, with "a". A note that ends without its own
// instruction gets " Check it." added when the level line has not already said so (see levelLines).
const unsupported = (what: string) => (type: string) => `This looks like ${what}. We have no source type for that, so we read it as ${type}.`;
const FLAG_NOTE: Record<Exclude<Flag, 'details-missing'>, (type: string) => string> = {
    'preprint': () => 'This is a preprint. It is not yet published in a journal.',
    'thesis': unsupported('a thesis'),
    'standard': unsupported('a standard'),
    'dataset': unsupported('a dataset'),
    'database': unsupported('a database'),
    'software': unsupported('software'),
    'poster': unsupported('a poster'),
    'presentation': unsupported('a presentation'),
    'whole-volume': () => 'This is a whole volume, not one piece inside it.',
    'container': () => 'This is the book or journal that holds other pieces, not one piece inside it.',
    'part': () => 'This is one part of a larger work.',
    'reference-entry': () => 'This is an entry in a reference work, such as an encyclopedia.',
    'ambiguous': () => 'The record could mean more than one kind of source.',
    'no-closer-type': () => 'We have no source type that fits this closely.',
    'unknown-type': () => 'We do not know what kind of source this record is.',
    'two-kinds': () => 'This page gives two kinds of source, so we read it as a webpage. Choose the right type.',
    'fallback': () => 'The page had no tags we could use.',
};
// Notes that already say what to do, so they never get " Check it." added.
const SELF_CONTAINED: Flag[] = ['preprint', 'two-kinds', 'fallback'];

function readAsLine(outcome: Outcome): string | undefined {
    const input = outcome.input;
    switch (input.kind) {
        case 'doi': return `Read as a DOI: ${input.doi}`;
        case 'isbn': return `Read as an ISBN: ${input.isbn}`;
        case 'url':
        case 'pdf': return 'Read as a web address.';
        case 'title': return 'Read as a title.';
        default: return undefined; // refused
    }
}

// The paragraphs for a result that is a source type (not a failure).
function resultLines(outcome: Outcome, result: Classification): string[] {
    const type = TYPE_NAME[result.type];

    // Not a level case: the lookup knew nothing, so we say what it was and was not able to read.
    if (result.flag === 'details-missing') {
        return [outcome.record === 'isbn'
            ? `Open Library does not know this ISBN. We read it as ${type}. Fill in its details yourself.`
            : `We could not read this book's details from the link. We read it as ${type}.`];
    }

    const lines: string[] = [];
    if (result.level === 'fallback') {
        lines.push(FALLBACK);
    } else if (result.level === 'low') {
        lines.push(`We read this as ${type} from weak clues. Check it.`);
    } else if (result.level === 'medium') {
        lines.push(`We read this as ${type}. We took this from the page's tags. Check it.`);
    } else {
        const from = outcome.record === 'doi' ? ' We took this from the DOI record.' : outcome.record === 'isbn' ? ' We took this from the ISBN record.' : '';
        lines.push(`We read this as ${type}.${from}`);
    }

    if (result.flag) {
        let note = FLAG_NOTE[result.flag](type);
        // The medium and low lines already end in "Check it."; the high line does not.
        if (result.level === 'high' && !SELF_CONTAINED.includes(result.flag)) note += ' Check it.';
        lines.push(note);
    }

    if (outcome.conflictWith) {
        lines.push(`The DOI record says ${TYPE_NAME[result.type]}, but the page says ${TYPE_NAME[outcome.conflictWith]}. We used the DOI record.`);
    }
    if (result.type === 'article-newspaper') lines.push(NEWS_NOTE);
    return lines;
}

// A failure: the message, and whether the typed text is to blame.
function failureAnswer(outcome: Outcome, failure: Failure): Pick<Answer, 'lines' | 'fieldInvalid' | 'heading'> {
    const kind = outcome.input.kind;
    const ofLookup = kind === 'doi' || kind === 'isbn'; // the lookup service, not a page
    switch (failure) {
        case 'not-found':
            // From a web address, the DOI came from the page, so the typed text is not to blame.
            if (kind === 'url') {
                return { heading: 'We could not find that source', fieldInvalid: false, lines: ['The page gives a DOI, but nothing matched it. Try the title instead.'] };
            }
            return { heading: 'We could not find that source', fieldInvalid: true, lines: ['Nothing matched that DOI. Check it for a missing or extra character, or type the title instead.'] };
        case 'busy':
            return { fieldInvalid: false, lines: ['The lookup service is busy. Try again in a minute. Your entry is kept.'] };
        case 'timeout':
            return { fieldInvalid: false, lines: [ofLookup
                ? 'The lookup took too long. Your entry is still in the box. Try again.'
                : 'We could not read that page in time. Your link is still in the box. Try again.'] };
        case 'too-many-redirects':
            return { fieldInvalid: false, lines: ['That link redirected too many times. Check it.'] };
        case 'blocked':
            return { fieldInvalid: false, lines: ['We could not read this page. The site may block automated reading.'] };
        case 'unavailable':
            return { fieldInvalid: false, lines: ['We could not reach the lookup service. Try again in a minute. Your entry is kept.'] };
    }
}

// How many matches a title Outcome holds, books and articles together. A failed group counts 0.
export function matchCount(outcome: Outcome): number {
    const { books, articles } = outcome.matches ?? {};
    return (Array.isArray(books) ? books.length : 0) + (Array.isArray(articles) ? articles.length : 0);
}

// The answer for a title: how many matches, or why there are none.
function titleAnswer(outcome: Outcome, readAs: string | undefined): Answer {
    const n = matchCount(outcome);
    if (n > 0) {
        return { readAs, tone: 'info', fieldInvalid: false, lines: [`We found ${n} ${n === 1 ? 'match' : 'matches'}. Choose the one you have.`] };
    }
    // No matches. If a search failed, we do not know that nothing matches.
    const { books, articles } = outcome.matches ?? {};
    if ((books !== undefined && 'failure' in books) || (articles !== undefined && 'failure' in articles)) {
        return { readAs, tone: 'failure', fieldInvalid: false, lines: ['We could not finish the search. Try again in a minute. Your entry is kept.'] };
    }
    return {
        readAs, tone: 'failure', fieldInvalid: false,
        heading: 'We could not find that source',
        lines: ['Nothing matched that title. Check the spelling, or paste its DOI, ISBN or web address instead.'],
    };
}

// The answer after the user chooses a match. A match with a DOI is an article or other work;
// one without is an Open Library book, which is a work, not an edition.
function chosenAnswer(input: Outcome['input'], chosen: Match): Answer {
    const readAs = `You chose: ${chosen.title}`;
    if (chosen.doi !== undefined) {
        return { readAs, tone: 'info', fieldInvalid: false, lines: resultLines({ input, record: 'doi' }, chosen.result) };
    }
    const second = chosen.editions !== undefined && chosen.editions > 1
        ? `Open Library lists ${chosen.editions} editions of it. To cite the one you used, paste its ISBN.`
        : 'To cite the edition you used, paste its ISBN.';
    return { readAs, tone: 'info', fieldInvalid: false, lines: ['We read this as a book.', second] };
}

// What to call a source on a match's line. A flag that names a kind wins over the type
// (a dataset must not read "Webpage"). The flags missing here fall back to the type's name.
const FLAG_KIND: Partial<Record<Flag, string>> = {
    'preprint': 'Preprint',
    'thesis': 'Thesis',
    'standard': 'Standard',
    'dataset': 'Dataset',
    'database': 'Database',
    'software': 'Software',
    'poster': 'Poster',
    'presentation': 'Presentation',
    'reference-entry': 'Reference entry',
    'container': 'Journal or series',
    'whole-volume': 'Whole volume',
    'part': 'Part of a larger work',
    'ambiguous': 'Text',
};
const TYPE_KIND: Record<SourceType, string> = {
    'article-journal': 'Journal article',
    'book': 'Book',
    'chapter': 'Chapter',
    'paper-conference': 'Conference paper',
    'report': 'Report',
    'article-newspaper': 'News story',
    'webpage': 'Webpage',
};

// The short line under a match's title, to tell works with the same title apart. Leaves out
// whatever is missing; gives '' when nothing is known.
export function matchLine(match: Match): string {
    // No DOI means an Open Library book: its year is the first publication, not the user's edition.
    if (match.doi === undefined) {
        if (match.author === undefined) return match.year === undefined ? '' : `First published ${match.year}`;
        return match.year === undefined ? match.author : `${match.author}, first published ${match.year}`;
    }

    const flag = match.result.flag;
    // Where the kind would mislead ("Webpage" for a grant), leave it out.
    const kind = flag === 'no-closer-type' || flag === 'unknown-type' ? undefined : (flag && FLAG_KIND[flag]) || TYPE_KIND[match.result.type];
    const who = [match.author, match.year].filter((part) => part !== undefined).join(', ');
    const what = [kind, match.container].filter((part) => part !== undefined).join(', ');
    return [who, what].filter((part) => part !== '').join('. ');
}

// The words under a match whose lookup failed, when the user chose it.
export function choiceFailed(failure: Failure): string {
    if (failure === 'busy') return 'The lookup service is busy. Choose this again in a minute.';
    if (failure === 'timeout') return 'This took too long to look up. Choose it again to retry.';
    if (failure === 'not-found') return 'We could not find the details of this one. Choose another match, or paste its DOI.';
    return 'We could not reach the lookup service. Choose this again in a minute.';
}

export function describe(outcome: Outcome): Answer {
    const readAs = readAsLine(outcome);
    const result = outcome.result;

    if (outcome.chosen !== undefined) return chosenAnswer(outcome.input, outcome.chosen);

    if (result === undefined) {
        switch (outcome.input.kind) {
            case 'pdf':
                return { readAs, tone: 'failure', fieldInvalid: true, lines: ['We cannot read PDF files yet. Paste the web page the PDF came from.'] };
            case 'title':
                return titleAnswer(outcome, readAs);
            default: // refused
                return { tone: 'failure', fieldInvalid: true, lines: [REFUSED] };
        }
    }

    if ('failure' in result) {
        return { readAs, tone: 'failure', ...failureAnswer(outcome, result.failure) };
    }
    return { readAs, tone: 'info', fieldInvalid: false, lines: resultLines(outcome, result) };
}
