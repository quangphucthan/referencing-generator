import { dig, firstText, fullTitle, get, namesText } from './records.ts';

// The book a chapter is in: its title, and its editors as the Editors field writes them.
// A detail the record doesn't have is undefined.
export type FoundBook = { title?: string; editor?: string };

// Asks Crossref for the book with this ISBN. Gives undefined when the request fails or no book is found.
export async function findBook(isbn: string): Promise<FoundBook | undefined> {
    const answer = await get(`https://api.crossref.org/works?filter=isbn:${isbn},type:edited-book,type:book,type:monograph,type:reference-book&rows=1&select=title,subtitle,editor`);
    
    if ('failure' in answer) return undefined;

    const book = dig(answer.body, 'message', 'items', 0);

    if (book === undefined) return undefined;

    const title = firstText(dig(book, 'title'));
    const subtitle = firstText(dig(book, 'subtitle'));
    
    return {
        title: title === undefined ? undefined : fullTitle(title, subtitle),
        editor: namesText(dig(book, 'editor')),
    }
}
