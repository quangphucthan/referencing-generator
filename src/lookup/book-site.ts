import { parseIsbn } from './isbn.ts';

// The book-site rule: a link to Open Library or Google Books is a book,
// even when the page itself says little. These two functions only look at the address.

// Is this address a book on Open Library or Google Books?
//   - Open Library: the host is openlibrary.org (or a part of it, such as www.openlibrary.org).
//   - Google Books, older addresses: the host starts with 'books.google.' (books.google.com,
//     books.google.co.uk, books.google.com.vn and so on: one per country).
//   - Google Books, newer addresses: the host starts with 'www.google.' AND the path starts with '/books/'.
export function isBookSite(url: string): boolean {
    if (!URL.canParse(url)) return false;

    const { hostname, pathname } = new URL(url);

    if (hostname === 'openlibrary.org' || hostname.endsWith('.openlibrary.org')) {
        return true;
    }

    if (/^(books|www)\.google\.((com|co)(\.[a-z]{2})?|[a-z]{2})$/.test(hostname)) {
        if (pathname.startsWith('/books/') || hostname.startsWith('books.')) return true;
    }

    return false;
}

// Is there an ISBN in this address? Look in the path and the query (pathname + search), for example
//   https://openlibrary.org/isbn/9780140328721           -> '9780140328721'
//   https://books.google.com/books?vid=ISBN0140328726    -> '0140328726'
export function isbnFromUrl(url: string): string | null {
    if (!URL.canParse(url)) return null;

    const { pathname, search } = new URL(url);
    const text = pathname + search;
    const digits = text.split(/[^0-9X]/i);

    for (const piece of digits) {
        const isbn = parseIsbn(piece);

        if (isbn) {
            return isbn;
        }
    }
    return null;
}
