import { dig, firstText, fullTitle, get, namesText } from './records.ts';
import type { Classification, LookupResult, SourceType } from './source-type.ts';
import type { Details } from '../details/details.ts';
import { conferenceDates } from './conference-dates.ts';
import { findBook } from './find-book.ts';
import { readEdition } from '../details/edition.ts';
import { websiteName } from './website-name.ts';
import { typeFromCrossref, typeFromDataCite, typeFromOtherRegistry } from './doi-type.ts';

// What a DOI record says about a journal article (and a chapter's, a conference paper's or a report's author and title), as the text each Review field shows.
// The record is doi.org's CSL JSON or Crossref's API `message`. A detail it lacks has no key.
// `publisher` and `URL` are never read: for an article they mean the website name and the address
// the user read, and the record knows neither. The DOI is the one we looked up, because the record changes its case.
export function detailsFromRecord(record: unknown, doi: string): Details {
    const author = namesText(dig(record, 'author'));
    const title = firstText(dig(record, 'title'));
    const number = firstText(dig(record, 'article-number'));
    const page = firstText(dig(record, 'page'));
    const issued = firstText(dig(record, 'issued', 'date-parts', 0, 0));
    const container = firstText(dig(record, 'container-title'));
    const volume = firstText(dig(record, 'volume'));
    const issue = firstText(dig(record, 'issue'));

    // The spreads add a key only when there is a value. A page that repeats the article number is left out.
    return {
        ...(author !== undefined && { author }),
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

// A date's [year, month, day] from Crossref's `date-parts`, or undefined when it is not a list of numbers.
function parts(date: unknown): number[] | undefined {
    const list = dig(date, 'date-parts', 0);
    return Array.isArray(list) && list.every((n) => typeof n === 'number') ? list : undefined;
}

async function conferenceDetails(record: unknown, doi: string): Promise<Details> {
    // doi.org gives the event as text only, so the full record comes from Crossref. A record with an event
    // object is already Crossref's own. If Crossref fails, the record we have is used.
    let full = record;
    if (typeof dig(record, 'event') !== 'object' || dig(record, 'event') === null) {
        const answer = await get(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
        const message = 'failure' in answer || answer.status !== 200 ? undefined : dig(answer.body, 'message');
        if (typeof message === 'object' && message !== null) full = message;
    }

    // Only author and title: the record's year is the publication date, not the conference's.
    const { author, title } = detailsFromRecord(full, doi);
    const event = dig(full, 'event');
    const eventTitle = typeof event === 'string' ? firstText(event) : firstText(dig(event, 'name'));
    const place = firstText(dig(event, 'location'))?.split(',')[0].trim();
    const issued = conferenceDates(parts(dig(event, 'start')), parts(dig(event, 'end')));
    return {
        ...(author !== undefined && { author }),
        ...(issued !== undefined && { issued }),
        ...(title !== undefined && { title }),
        ...(eventTitle !== undefined && { 'event-title': eventTitle }),
        ...(place && { 'event-place': place }),
    };
}

async function chapterDetails(record: unknown, doi: string): Promise<Details> {
    // A chapter's book is in another record, found by the ISBN. With no ISBN there is no second request.
    const isbn = firstText(dig(record, 'ISBN'));
    const book = isbn === undefined ? undefined : await findBook(isbn);

    // Only these three suit a chapter: the rest of detailsFromRecord (volume, pages...) does not.
    const { author, issued, title } = detailsFromRecord(record, doi);
    const editor = book?.editor ?? namesText(dig(record, 'editor'));
    // With an ISSN, the record's first title is the series, not the book.
    const container = book?.title ?? (firstText(dig(record, 'ISSN')) === undefined ? firstText(dig(record, 'container-title')) : undefined);
    const editionText = firstText(dig(record, 'edition-number'));
    const editionNumber = editionText === undefined ? undefined : readEdition(editionText);
    const publisher = firstText(dig(record, 'publisher'));
    const place = firstText(dig(record, 'publisher-location'));
    return {
        ...(author !== undefined && { author }),
        ...(issued !== undefined && { issued }),
        ...(title !== undefined && { title }),
        ...(editor !== undefined && { editor }),
        ...(container !== undefined && { 'container-title': container }),
        ...(editionNumber !== undefined && editionNumber > 1 && { edition: String(editionNumber) }),
        ...(publisher !== undefined && { publisher }),
        ...(place !== undefined && { 'publisher-place': place }),
        DOI: doi,
    };
}

function reportDetails(record: unknown, doi: string): Details {
    // Only these three: the record holds no report number, no government's name and no date accessed.
    const { author, issued, title } = detailsFromRecord(record, doi);
    const publisher = websiteName(record);
    // Crossref's own `URL` is only the DOI link, so the report's page comes first.
    const url = firstText(dig(record, 'resource', 'primary', 'URL')) ?? firstText(dig(record, 'URL'));
    return {
        ...(author !== undefined && { author }),
        ...(issued !== undefined && { issued }),
        ...(title !== undefined && { title }),
        ...(publisher !== undefined && { publisher }),
        ...(url !== undefined && { URL: url }),
    };
}

// The types that give details, each with the function that reads them from the record.
const detailsBy: Partial<Record<SourceType, (record: unknown, doi: string) => Details | Promise<Details>>> = {
    'article-journal': detailsFromRecord,
    'paper-conference': conferenceDetails,
    chapter: chapterDetails,
    report: reportDetails,
};

// A type in the table with no flag (a preprint is flagged) gets its details from the record.
export function givesDetails(result: Classification): boolean {
    return result.type in detailsBy && result.flag === undefined;
}

async function withDetails(result: Classification, record: unknown, doi: string): Promise<LookupResult> {
    const read = detailsBy[result.type];
    if (read === undefined || !givesDetails(result)) return result;
    return { ...result, details: await read(record, doi) };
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
