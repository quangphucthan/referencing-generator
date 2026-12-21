// One author, as read from the field. CSL calls an organisation's name `literal`: it is printed as it is.
export type AuthorName = { family: string; given: string; suffix?: string } | { literal: string };

// Splits text at a separator, but not at one inside double quotes. The quotes stay in the pieces.
//   splitOutsideQuotes('"Skills, Work"; Smith, John', ';')  gives  ['"Skills, Work"', ' Smith, John']
function splitOutsideQuotes(text: string, separator: ',' | ';'): string[] {
    // A piece is a run of quoted parts and of characters that are not the separator.
    return text.match(new RegExp(`(?:"[^"]*"|[^${separator}])+`, 'g')) ?? [];
}

// Reads the Authors field into names: "Nguyen, Thi Lan; The Fictional Group".
// A semicolon ends an author. A comma splits a name: family, given, and sometimes a suffix such as Jr.
// A name with no comma is an organisation.
export function readAuthors(text: string): AuthorName[] {
    const authors: AuthorName[] = [];

    for (const author of splitOutsideQuotes(text, ';')) {
        const parts = splitOutsideQuotes(author, ',')
            .map((part) => part.replaceAll('"', '').trim())
            .filter((part) => part !== '');

        if (parts.length === 1) {
            authors.push({ literal: parts[0] });
        }
        else if (parts.length === 2) {
            authors.push({ family: parts[0], given: parts[1]});
        }
        else if (parts.length === 3) {
            authors.push({ family: parts[0], given: parts[1], suffix: parts[2] });
        }
        else if (parts.length > 3) {
            // If there are more than 3 parts, treat it as an organisation name
            authors.push({ literal: author.trim() });
        }
    }
    
    return authors;
}