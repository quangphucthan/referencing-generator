// Checks whether some pasted text is an ISBN.
// Returns the ISBN with spaces and hyphens taken out (and a final x made upper-case),
// or null if it isn't a valid ISBN.

export function parseIsbn(text: string): string | null {
    // Remove all spaces and hyphens
    text = text.replaceAll(/[\s-]/g, '').toUpperCase();

    // ISBN-13
    if (text.length === 13 && (text.startsWith('978') || text.startsWith('979'))) {
        let total = 0;

        for (let i = 0; i < 12; i++) {
            const digit = Number.parseInt(text[i], 10);
            if (Number.isNaN(digit)) {
                return null;
            }
            total += digit * (i % 2 === 0 ? 1 : 3);
        }

        const checkDigit = Number.parseInt(text[12], 10);
        if (Number.isNaN(checkDigit)) {
            return null;
        }
        total += checkDigit;

        if (total % 10 !== 0) {
            return null;
        }

        return text;
    }
    // ISBN-10
    if (text.length === 10) {
        let total = 0;

        for (let i = 0; i < 9; i++) {
            const digit = Number.parseInt(text[i], 10);
            if (Number.isNaN(digit)) {
                return null;
            }
            total += digit * (10 - i);
        }

        const lastChar = text[9];
        let checkDigit: number;

        if (lastChar === 'X') {
            checkDigit = 10;
        }
        else {
            checkDigit = Number.parseInt(lastChar, 10);
            if (Number.isNaN(checkDigit)) {
                return null;
            }
        }
        total += checkDigit;

        if (total % 11 !== 0) {
            return null;
        }

        return text;
    }

    return null;
}
