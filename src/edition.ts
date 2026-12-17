const WORDS = [
    'first',
    'second',
    'third',
    'fourth',
    'fifth',
    'sixth',
    'seventh',
    'eighth',
    'ninth',
    'tenth']

// Reads the number of an edition from text such as "2nd ed." or "Fifth Edition".
// Gives 1 for a first edition, and undefined when the text names no edition we can read. English only.
export function readEdition(text: string): number | undefined {
    const trimText = text.trim().toLowerCase();

    if (trimText.includes('anniversary')) return undefined;
    if (/^\d{1,2}$/.test(trimText)) return Number(trimText);

    const digits = trimText.match(/(\d+)(?:st|nd|rd|th)/);
    if (digits) return Number(digits[1]);

    const words = trimText.split(/[^\w-]+/);
    const position = WORDS.findIndex((word) => words.includes(word));
    return position === -1 ? undefined : position + 1;
}
