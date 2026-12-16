// Details in, the reference as HTML out, with a marker such as ⟦2⟧ where a missing detail goes.
import type { DetailName, Details, Needs } from './details.ts';
import type { RenderEngine } from './engine.ts';
import { missingDetails } from './missing-details.ts';
import { readAuthors } from './author-names.ts';

// citeproc swaps straight quote marks for curly ones, and " for ', but RMIT's guide uses straight ones.
// So each kind is swapped for a character nobody types while it renders, then put back.
const DOUBLE = '';
const SINGLE = '';

export function referenceHtml(engine: RenderEngine, typed: Details, needs: Needs): string {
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

    const { author, issued, accessed, ...others } = printed;
    const item = {
        id: 'preview',
        type: 'article-journal',
        ...others,
        ...(author && { author: readAuthors(author) }),
        // Only four digits are surely a year. "2021a" or "in press" is printed as typed.
        ...(issued && { issued: /^\d{4}$/.test(issued) ? { 'date-parts': [[Number(issued)]] } : { literal: issued } }),
        ...(accessed && { accessed: { literal: accessed } }),
    };

    // JSON.parse hands every text in the item to this function, names included.
    const hidden = JSON.parse(JSON.stringify(item), (_key, value) =>
        typeof value === 'string' ? value.replace(/[“”"]/g, DOUBLE).replace(/[‘’']/g, SINGLE) : value);
    const html = engine.renderBibliography([hidden])[0]?.html ?? '';
    return html.replaceAll(DOUBLE, '"').replaceAll(SINGLE, "'");
}
