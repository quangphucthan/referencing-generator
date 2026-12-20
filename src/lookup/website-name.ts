import { dig, firstText } from './records.ts';

// The website's name for a report, as RMIT writes it before the word "website". `record` is the report's DOI record.
// RMIT shortens the name only when the organisation is also the author: "RBA website", but
// "Reserve Bank of Australia website" when a person wrote it.
export function websiteName(record: unknown): string | undefined {
    const publisher = firstText(dig(record, 'publisher'));
    const authors = dig(record, 'author');
    const institution = dig(record, 'institution', 0);

    const instName = firstText(dig(institution, 'name'));
    const instAcronym = firstText(dig(institution, 'acronym'));

    if (Array.isArray(authors) && authors.some((author) => dig(author, 'family'))) {
        return publisher;
    }
    else if ((instName === publisher || instName === undefined) && instAcronym !== undefined) {
        return instAcronym;
    }

    return publisher;
}