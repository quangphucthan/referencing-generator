// All the words the first screen shows live in this file. No DOM and no network: it turns an
// Outcome into plain text, so a test can check it and the owner can reword it in one place.
import type { Outcome } from './classify.ts';
import type { Classification, Failure, Flag, SourceType } from './source-type.ts';

export type Answer = {
    readAs?: string; // the "Read as ..." line; absent for refused input and empty input
    lines: string[]; // message paragraphs, in order
    tone: 'info' | 'failure'; // failure: check-coloured bar; info: ink bar
    fieldInvalid: boolean; // true only when the problem is the text typed
    heading?: string; // only for not-found
};

export const LOOKING_UP = 'Looking up…';

export const EMPTY_ANSWER: Answer = {
    lines: ['Paste or type a DOI, an ISBN or a web address first.'],
    tone: 'failure',
    fieldInvalid: true,
};

export const ERROR_ANSWER: Answer = {
    lines: ['Something went wrong on our side. Your entry is kept. Try again.'],
    tone: 'failure',
    fieldInvalid: false,
};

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
            ? `Open Library does not know this ISBN. We read it as ${type}.`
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

export function describe(outcome: Outcome): Answer {
    const readAs = readAsLine(outcome);
    const result = outcome.result;

    if (result === undefined) {
        switch (outcome.input.kind) {
            case 'pdf':
                return { readAs, tone: 'failure', fieldInvalid: true, lines: ['We cannot read PDF files yet. Paste the web page the PDF came from.'] };
            case 'title':
                return { readAs, tone: 'info', fieldInvalid: false, lines: ['We cannot look up titles yet. Paste a DOI, an ISBN or a web address.'] };
            default: // refused
                return { tone: 'failure', fieldInvalid: true, lines: [REFUSED] };
        }
    }

    if ('failure' in result) {
        return { readAs, tone: 'failure', ...failureAnswer(outcome, result.failure) };
    }
    return { readAs, tone: 'info', fieldInvalid: false, lines: resultLines(outcome, result) };
}
