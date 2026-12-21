// Details in, the reference as HTML and as plain text out, with a marker such as ⟦2⟧ where a missing detail goes.
import type { DetailName, Details, Needs } from '../details/details.ts';
import type { RenderEngine } from './engine.ts';
import { missingDetails } from '../details/missing-details.ts';
import { readAuthors } from '../details/author-names.ts';
import { readEdition } from '../details/edition.ts';

// citeproc swaps straight quote marks for curly ones, and " for ', but RMIT's guide uses straight ones.
// So each kind is swapped for a character nobody types while it renders, then put back.
const DOUBLE = '\uE000';
const SINGLE = '\uE001';

// The two versions of one reference: HTML with its italics, and plain text.
export type Reference = { html: string; text: string };

// citeproc puts a comma before "and" when the last name is `literal`, whatever the style says.
// So an organisation is given as `family`, which it prints as it is, and the style's rule is followed.
function namesForCiteproc(text: string) {
    return readAuthors(text).map((name) => ('literal' in name ? { family: name.literal } : name));
}

export function renderReference(engine: RenderEngine, typed: Details, needs: Needs): Reference {
    // Spaces alone are no detail. The brackets go too, so nothing typed can look like a marker.
    const details: Details = {};
    for (const [name, value] of Object.entries(typed)) {
        const text = (value ?? '').replace(/[⟦⟧]/g, '').trim();
        if (text !== '') details[name as DetailName] = text;
    }

    // What to print: the style's own words for an absent detail, then what the source has, then the markers.
    // A marker has no letters, because some styles change the case of text.
    const printed: Details = { ...needs.statedAbsence, ...details };
    missingDetails(details, needs).forEach((entry, i) => {
        const name = Array.isArray(entry) ? entry[0] : entry; // a group such as page and number has one marker
        if (name !== undefined) printed[name] = `⟦${i + 1}⟧`;
    });

    // The engine writes "2nd edn" only from a bare number: a number is printed as itself, a first edition
    // is left out, and any other text is printed as typed.
    if (printed.edition !== undefined) {
        const number = readEdition(printed.edition);
        if (number === 1) delete printed.edition;
        else if (number !== undefined) printed.edition = String(number);
    }

    const { author, editor, issued, accessed, ...others } = printed;
    const item = {
        id: 'preview',
        type: needs.type,
        ...others,
        ...(author && { author: namesForCiteproc(author) }),
        // CSL's event-title is read by the style as `event`.
        ...(printed['event-title'] && { event: printed['event-title'] }),
        ...(editor && { editor: namesForCiteproc(editor) }), // editors are written like authors
        // Only four digits are surely a year. "2021a" or "in press" is printed as typed.
        ...(issued && { issued: /^\d{4}$/.test(issued) ? { 'date-parts': [[Number(issued)]] } : { literal: issued } }),
        ...(accessed && { accessed: { literal: accessed } }),
    };

    // JSON.parse hands every text in the item to this function, names included.
    const hidden = JSON.parse(JSON.stringify(item), (_key, value) =>
        typeof value === 'string' ? value.replace(/[“”"]/g, DOUBLE).replace(/[‘’']/g, SINGLE) : value);
    const entry = engine.renderBibliography([hidden])[0];
    const restore = (rendered: string) => rendered.replaceAll(DOUBLE, '"').replaceAll(SINGLE, "'");
    return { html: restore(entry?.html ?? ''), text: restore(entry?.text ?? '') };
}

// Puts each Gap's words, in square brackets, where its marker is, in both versions.
// Typed brackets were stripped, so every marker has its word.
export function fillGaps(reference: Reference, words: string[]): Reference {
    const fill = (version: string) => version.replace(/⟦(\d+)⟧/g, (_marker, n) => `[${words[Number(n) - 1]}]`);
    return { html: fill(reference.html), text: fill(reference.text) };
}
