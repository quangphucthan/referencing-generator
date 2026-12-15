import { LOOKUP_TIMEOUT_MS } from './source-type.ts';
import type { Failure, LookupResult } from './source-type.ts';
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
            return typeof cslType === 'string' ? typeFromCrossref(cslType) : unavailable;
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
            return typeof cslType === 'string' ? typeFromCrossref(cslType) : unavailable;
        }
        if (registry === 'DataCite') {
            // 3. DataCite's own CSL type is lossy, so use resourceTypeGeneral. No CSL Accept header here:
            // with it DataCite answers in CSL, which has no resourceTypeGeneral.
            const dataCite = await get(`https://api.datacite.org/dois/${id}`);
            if ('failure' in dataCite) return dataCite;
            const general = dig(dataCite.body, 'data', 'attributes', 'types', 'resourceTypeGeneral');
            return dataCite.status === 200 && typeof general === 'string' ? typeFromDataCite(general) : unavailable;
        }
        return typeof cslType === 'string' ? typeFromOtherRegistry(cslType) : unavailable;
    }

    // 4. doi.org has no usable record (a 404 means the DOI does not exist), so try Crossref's API.
    // No "mailto=": the project has no public contact address yet, and the owner's own must never be used.
    // No CSL Accept header either: Crossref answers 406 to it.
    const crossref = await get(`https://api.crossref.org/works/${id}`);
    if ('failure' in crossref) return crossref;
    if (crossref.status === 404) return { failure: 'not-found' };
    const type = dig(crossref.body, 'message', 'type');
    return crossref.status === 200 && typeof type === 'string' ? typeFromCrossref(type) : unavailable;
}
