import type { Details, Needs, RequiredDetail } from './details.ts';

// Which required details the source doesn't have, in the order `needs.required` lists them.
// A group such as ['page', 'number'] comes back whole, and only when all of its details are absent.
export function missingDetails(details: Details, needs: Needs): RequiredDetail[] {
    // filter keeps an item when the answer is true
    return needs.required.filter((detail) => {
        if (Array.isArray(detail)) return detail.every((d) => !details[d]);
        if (details[detail]) return false; // the source has it
        if (needs.statedAbsence[detail] !== undefined) return false; // the style prints its own words

        const otherDetail = needs.notRequiredWhen[detail];
        return otherDetail === undefined || !details[otherDetail]; // missing, unless another detail replaces it
    });
}