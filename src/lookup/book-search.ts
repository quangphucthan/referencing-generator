import { get } from './doi-lookup.ts';
import type { SearchResult, Match } from './source-type.ts';

// One book in Open Library's answer. A `?` means the detail can be missing.
type Book = {
    title: string;
    subtitle?: string;
    author_name?: string[];
    first_publish_year?: number;
    edition_count?: number;
};

// Searches Open Library for books by title. Gives up to 3 matches, in Open Library's own order.
export async function searchBooks(title: string): Promise<SearchResult> {
    const response = await get(`https://openlibrary.org/search.json?q=${encodeURIComponent(title)}&limit=3&fields=title,subtitle,author_name,first_publish_year,edition_count`);
    
    if ("failure" in response) {
        return response;
    }

    const books = (response.body as { docs?: Book[] } | undefined)?.docs;

    if (!books || response.status !== 200) {
        return {
            failure: 'unavailable'
        }
    }

    const matches: Match[] = books.map(book => ({
        title: book.subtitle ? `${book.title}: ${book.subtitle}` : book.title,
        result: { type: 'book', level: 'high' },
        author: book.author_name?.[0],
        year: book.first_publish_year,
        editions: book.edition_count
    }));

    return matches;
}
