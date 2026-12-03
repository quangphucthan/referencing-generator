import { parseIsbn } from './isbn.ts';

export type Input =
    | { kind: 'doi'; doi: string; url?: string }
    | { kind: 'isbn'; isbn: string }
    | { kind: 'url'; url: string }
    | { kind: 'pdf'; url: string }
    | { kind: 'refused' }
    | { kind: 'title'; title: string };

// This pattern comes from a Crossref blog, not a standard
// It is lenient on purpose: a false match only fails the lookup later
// In findDoi it must start the text or follow a non-alphanumeric character, so `a10.5555/x` is no DOI
const DOI_START = String.raw`(?:^|(?<=[^A-Za-z0-9]))10\.\d{4,9}/\S+`;
const DOI_ANYWHERE = new RegExp(DOI_START);
const DOI_WHOLE = /^10\.\d{4,9}\/\S+$/;

export function findDoi(text: string): string | null {
    return text.match(DOI_ANYWHERE)?.[0] ?? null;
}

const decode = (s: string) => {
    try {
        return decodeURIComponent(s);
    } catch {
        return s; // a malformed escape such as %E0%A4%A: use the raw text
    }
};

// Whether the text is a web address. `new URL` also accepts `doi:10.5555/x`, `isbn:...` and
// `Title: a subtitle`, so we also need no whitespace and a scheme that is not doi: or isbn:
function parseWebAddress(text: string): URL | null {
    if (/\s/.test(text)) return null;
    let url: URL;
    try {
        url = new URL(text);
    } catch {
        return null;
    }
    return url.protocol === 'doi:' || url.protocol === 'isbn:' ? null : url;
}

function fromWebAddress(text: string, url: URL): Input {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return { kind: 'refused' };
    const path = decode(url.pathname); // url.search and url.hash are ignored
    const doiPath = path.replace(/^\//, '');
    if ((url.hostname === 'doi.org' || url.hostname === 'dx.doi.org') && DOI_WHOLE.test(doiPath)) {
        return { kind: 'doi', doi: doiPath };
    }
    const doi = findDoi(path);
    if (doi) return { kind: 'doi', doi, url: text };
    if (/\.pdf$/i.test(url.pathname)) return { kind: 'pdf', url: text };
    return { kind: 'url', url: text };
}

export function readInput(text: string): Input {
    const trimmed = text.trim();

    const url = parseWebAddress(trimmed);
    if (url) return fromWebAddress(trimmed, url);

    const bare = trimmed.replace(/^doi:/i, '');
    if (DOI_WHOLE.test(bare)) return { kind: 'doi', doi: bare };

    // The label is our choice, like `doi:`. A label with an invalid rest falls through to a title.
    const isbn = parseIsbn(trimmed.replace(/^ISBN(?:-1[03])?:?/i, ''));
    if (isbn) return { kind: 'isbn', isbn };

    return { kind: 'title', title: trimmed };
}
