import { LOOKUP_TIMEOUT_MS } from './source-type.ts';
import type { Classification, Failure, LookupResult } from './source-type.ts';
import type { Details } from '../details/details.ts';
import { typeFromCrossref, typeFromDataCite, typeFromOtherRegistry } from './doi-type.ts';

// One request. Gives back the status and the JSON body (undefined if the body is not JSON),
// or a Failure. A 429 is "busy" for every service, so it is handled here once.
export async function get(url: string, headers?: Record<string, string>): Promise<{ status: number; body: unknown } | { failure: Failure }> {
    try {
        const response = await fetch(url, { headers, signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
        if (response.status === 429) return { failure: 'busy' };
        const body: unknown = await response.json().catch(() => undefined);
        return { status: response.status, body };
    } catch (error) {
        // AbortSignal.timeout() makes fetch throw an error named TimeoutError.
        return { failure: error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'unavailable' };
    }
}

// Reads body.a.b.c without crashing when a part is missing: gives undefined instead.
export function dig(value: unknown, ...keys: (string | number)[]): unknown {
    for (const key of keys) {
        if (typeof value !== 'object' || value === null) return undefined;
        value = (value as Record<string | number, unknown>)[key];
    }
    return value;
}

// Crossref titles carry markup and entities (research.md). Gives clean text, or undefined when
// the value is not text or nothing is left. The order matters: tags first, so that a "<" we
// decode afterwards is not taken for a tag. "&amp;" goes last so "&amp;lt;" stays "&lt;".
// A tag starts with a letter straight after the "<", so "p < 0.05" is left alone.
// ponytail: dropping tags loses italics inside a title. Keep them if the engine needs them.
export function clean(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const text = value
        .replace(/<\/?[a-z][^<>]*>/gi, '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
    return text === '' ? undefined : text;
}

// The subtitle is a separate field. Add it unless the title already holds it.
export function fullTitle(title: string, subtitle: string | undefined): string {
    return subtitle !== undefined && !title.toLowerCase().includes(subtitle.toLowerCase()) ? `${title}: ${subtitle}` : title;
}

// doi.org sends a string, Crossref's API sends an array of strings, and a year or a volume can be a number.
// Gives clean text, or undefined.
function firstText(value: unknown): string | undefined {
    const item = Array.isArray(value) ? value[0] : value;
    return clean(typeof item === 'number' ? String(item) : item);
}

// One author as the Authors field writes it: "Family, Given" or "Family, Given, Suffix". An organisation is
// its name alone, in double quotes when it has a comma or semicolon so the names can be read back.
// The name is in `family` (people, and DataCite organisations), `name` (Crossref) or `literal` (CSL).
function authorText(author: unknown): string | undefined {
    const family = clean(dig(author, 'family')) ?? clean(dig(author, 'name')) ?? clean(dig(author, 'literal'));
    if (family === undefined) return undefined;
    // A family name with a comma or semicolon is quoted, so it is read back as one name.
    const name = /[,;]/.test(family) ? `"${family}"` : family;
    const given = clean(dig(author, 'given'));
    if (given === undefined) return name;
    const suffix = clean(dig(author, 'suffix'));
    return suffix === undefined ? `${name}, ${given}` : `${name}, ${given}, ${suffix}`;
}

// What a DOI record says about a journal article, as the text each Review field shows.
// The record is doi.org's CSL JSON or Crossref's API `message`. A detail it lacks has no key.
// `publisher` and `URL` are never read: for an article they mean the website name and the address
// the user read, and the record knows neither. The DOI is the one we looked up, because the record changes its case.
export function detailsFromRecord(record: unknown, doi: string): Details {
    const list = dig(record, 'author');
    const authors = Array.isArray(list) ? list.map(authorText).filter((author) => author !== undefined) : [];
    const title = firstText(dig(record, 'title'));
    const number = firstText(dig(record, 'article-number'));
    const page = firstText(dig(record, 'page'));
    const issued = firstText(dig(record, 'issued', 'date-parts', 0, 0));
    const container = firstText(dig(record, 'container-title'));
    const volume = firstText(dig(record, 'volume'));
    const issue = firstText(dig(record, 'issue'));

    // The spreads add a key only when there is a value. A page that repeats the article number is left out.
    return {
        ...(authors.length > 0 && { author: authors.join('; ') }),
        ...(issued !== undefined && { issued }),
        ...(title !== undefined && { title: fullTitle(title, firstText(dig(record, 'subtitle'))) }),
        ...(container !== undefined && { 'container-title': container }),
        ...(volume !== undefined && { volume }),
        ...(issue !== undefined && { issue }),
        ...(page !== undefined && page !== number && { page }),
        ...(number !== undefined && { number }),
        DOI: doi,
    };
}

// A journal article with no flag (a preprint is flagged) gets its details from the record.
export function givesDetails(result: Classification): boolean {
    return result.type === 'article-journal' && result.flag === undefined;
}

function withDetails(result: Classification, record: unknown, doi: string): LookupResult {
    return givesDetails(result) ? { ...result, details: detailsFromRecord(record, doi) } : result;
}

const unavailable: LookupResult = { failure: 'unavailable' };

// Asks the DOI services which Source type a DOI is (design doc sections 3.2 R1 and R2, 4.1, 4.2, 6).
// It takes a clean DOI like "10.5555/example.001"; stripping "doi:" or "https://doi.org/" is done elsewhere.
export async function lookupDoi(doi: string): Promise<LookupResult> {
    const id = encodeURIComponent(doi);

    // 1. doi.org. Only this request asks for CSL JSON.
    const record = await get(`https://doi.org/${id}`, { Accept: 'application/vnd.citationstyles.csl+json' });
    if ('failure' in record) return record;

    if (record.status === 200) {
        // A 200 that is not JSON (say, a captive-portal page) means the network path can't be trusted.
        if (typeof record.body !== 'object' || record.body === null) return unavailable;
        const cslType = dig(record.body, 'type');
        if (dig(record.body, 'source') === 'Crossref') {
            return typeof cslType === 'string' ? withDetails(typeFromCrossref(cslType), record.body, doi) : unavailable;
        }

        // 2. No "source", so ask which registry the DOI belongs to.
        const ra = await get(`https://doi.org/ra/${id}`);
        if ('failure' in ra) return ra;
        if (ra.status !== 200) return unavailable;
        const entry = dig(ra.body, 0);
        if (dig(entry, 'status') === 'DOI does not exist') return { failure: 'not-found' };
        const registry = dig(entry, 'RA');
        if (typeof registry !== 'string') return unavailable;

        if (registry === 'Crossref') {
            // "source" is undocumented, so a Crossref DOI without it still gets the Crossref ids.
            return typeof cslType === 'string' ? withDetails(typeFromCrossref(cslType), record.body, doi) : unavailable;
        }
        if (registry === 'DataCite') {
            // 3. DataCite's own CSL type is lossy, so use resourceTypeGeneral. No CSL Accept header here:
            // with it DataCite answers in CSL, which has no resourceTypeGeneral.
            const dataCite = await get(`https://api.datacite.org/dois/${id}`);
            if ('failure' in dataCite) return dataCite;
            const general = dig(dataCite.body, 'data', 'attributes', 'types', 'resourceTypeGeneral');
            return dataCite.status === 200 && typeof general === 'string' ? withDetails(typeFromDataCite(general), record.body, doi) : unavailable;
        }
        return typeof cslType === 'string' ? withDetails(typeFromOtherRegistry(cslType), record.body, doi) : unavailable;
    }

    // 4. doi.org has no usable record (a 404 means the DOI does not exist), so try Crossref's API.
    // No "mailto=": the project has no public contact address yet, and the owner's own must never be used.
    // No CSL Accept header either: Crossref answers 406 to it.
    const crossref = await get(`https://api.crossref.org/works/${id}`);
    if ('failure' in crossref) return crossref;
    if (crossref.status === 404) return { failure: 'not-found' };
    const type = dig(crossref.body, 'message', 'type');
    return crossref.status === 200 && typeof type === 'string' ? withDetails(typeFromCrossref(type), dig(crossref.body, 'message'), doi) : unavailable;
}
