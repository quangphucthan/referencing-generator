// The Review view: the details of a journal article in fields the user can correct.
// It is a second view in the same page. The address decides which view shows: "#review" shows
// Review (when one is open), anything else shows Find, so the browser's Back and Forward work.
import { RMIT_ARTICLE } from './details.ts';
import type { DetailName, Details } from './details.ts';
import { missingDetails } from './missing-details.ts';
import {
    fieldTag, missingLine, REVIEW_HEADING, REVIEW_PAGE_TITLE, REVIEW_INTRO, GROUP_FILL_IN, GROUP_CHECK,
    LABELS, HINTS, NO_YEAR_NOTE, BACK_TO_FIND,
} from './wording.ts';
import type { Answer } from './wording.ts';

const findView = document.getElementById('find-view') as HTMLElement;
const reviewView = document.getElementById('review-view') as HTMLElement;
const findTitle = document.title;

// Review has the same read-as line and notice as Find, so both draw them here.
// The id differs per view, because both views are in the page at once.
export function drawAnswer(region: HTMLElement, answer: Answer, messageId: string): void {
    if (answer.readAs !== undefined) {
        const readAs = document.createElement('p');
        readAs.className = 'read-as';
        readAs.textContent = answer.readAs;
        region.append(readAs);
    }

    // The Notice is the bar with the message beside it.
    const notice = document.createElement('div');
    notice.id = messageId;
    notice.className = answer.tone === 'failure' ? 'notice notice--failure' : 'notice notice--info';
    if (answer.heading !== undefined) {
        const heading = document.createElement('h2');
        heading.textContent = answer.heading;
        notice.append(heading);
    }
    for (const line of answer.lines) {
        const p = document.createElement('p');
        p.textContent = line;
        notice.append(p);
    }
    region.append(notice);
}

let isOpen = false;

// Shows Review or Find, to match the address. The page title and the cursor follow.
function showView(): void {
    const review = location.hash === '#review' && isOpen;
    findView.hidden = review;
    reviewView.hidden = !review;
    document.title = review ? REVIEW_PAGE_TITLE : findTitle;
    (review ? reviewView : findView).querySelector('h1')?.focus();
}

// Setting the hash fires no event when it is already "#review", so show the view here too.
export function goToReview(): void {
    if (location.hash !== '#review') location.hash = '#review';
    showView();
}

// A new lookup closes the open review, so a slow lookup cannot replace fields someone is typing in.
export function closeReview(): void {
    reviewView.replaceChildren();
    isOpen = false;
}

// Start-up: a reload on "#review" shows Find, so drop the hash. No focus move.
if (location.hash !== '') history.replaceState(null, '', location.pathname + location.search);
addEventListener('hashchange', showView);

// The order of the fields. The last three are only needed when the article has no DOI.
const ORDER: DetailName[] = ['author', 'issued', 'title', 'container-title', 'volume', 'issue', 'page', 'number', 'DOI', 'publisher', 'URL', 'accessed'];
const EXTRA: DetailName[] = ['publisher', 'URL', 'accessed'];
const SHORT: DetailName[] = ['volume', 'issue', 'page'];
const TALL: Partial<Record<DetailName, number>> = { author: 3, title: 2 }; // these two are textareas, with this many rows

type Field = { input: HTMLInputElement | HTMLTextAreaElement; row: HTMLElement; tag: HTMLElement };

// Builds the fields once, then goes to Review. Typed values stay while the user goes back and returns,
// because the fields stay in the page. After this, only the tags, the note, the count and the extra rows change.
export function openReview(answer: Answer, lookedUp: Details): void {
    reviewView.replaceChildren();

    const h1 = document.createElement('h1');
    h1.tabIndex = -1;
    h1.textContent = REVIEW_HEADING;
    const answerRegion = document.createElement('div');
    drawAnswer(answerRegion, answer, 'review-message');
    const intro = document.createElement('p');
    intro.textContent = REVIEW_INTRO;

    // A live region for the count. It is never display: none, or screen readers would not announce it.
    const count = document.createElement('p');
    count.setAttribute('role', 'status');

    // The groups are fixed now. A field does not jump to another group when it is filled in.
    const missingAtStart = missingDetails(lookedUp, RMIT_ARTICLE).flat();
    const fillIn = document.createElement('section');
    const check = document.createElement('section');
    const fields = new Map<DetailName, Field>();
    let yearNote: HTMLElement | undefined;
    let shortFields: HTMLElement | undefined;

    for (const name of ORDER) {
        const group = missingAtStart.includes(name) ? fillIn : check;
        const row = document.createElement('div');
        row.className = 'review-field';

        const input = document.createElement(TALL[name] === undefined ? 'input' : 'textarea');
        input.id = `review-${name}`;
        input.value = lookedUp[name] ?? ''; // .value puts text in as plain text, never as HTML
        if (input instanceof HTMLInputElement) input.type = 'text';
        else input.rows = TALL[name] ?? 2;
        input.autocomplete = 'off';
        input.spellcheck = false;

        const label = document.createElement('label');
        label.htmlFor = input.id;
        label.textContent = LABELS[name];
        const tag = document.createElement('span');
        tag.className = 'tag';
        tag.id = `review-${name}-tag`;
        const labelLine = document.createElement('div');
        labelLine.className = 'label-line';
        labelLine.append(label, tag);
        row.append(labelLine);

        // The tag, the hint and the year note all describe the field.
        const described = [tag.id];
        const hint = HINTS[name];
        if (hint !== undefined) {
            const p = document.createElement('p');
            p.className = 'hint';
            p.id = `review-${name}-hint`;
            p.textContent = hint;
            row.append(p);
            described.push(p.id);
        }
        if (name === 'issued') {
            yearNote = document.createElement('p');
            yearNote.className = 'hint';
            yearNote.id = 'review-issued-note';
            row.append(yearNote);
            described.push(yearNote.id);
        }
        input.setAttribute('aria-describedby', described.join(' '));
        row.append(input);
        fields.set(name, { input, row, tag });

        // The three short fields sit side by side, in one row per group.
        if (SHORT.includes(name)) {
            if (shortFields === undefined || shortFields.parentElement !== group) {
                shortFields = document.createElement('div');
                shortFields.className = 'short-fields';
                group.append(shortFields);
            }
            shortFields.append(row);
        } else {
            group.append(row);
        }
    }

    // Reads every field, asks which details are missing now, and updates the words around the fields.
    function refresh(): void {
        const now: Details = {};
        for (const [name, field] of fields) now[name] = field.input.value.trim(); // only spaces is empty
        const missing = missingDetails(now, RMIT_ARTICLE);
        const missingNames = missing.flat();

        for (const [name, field] of fields) {
            const tag = fieldTag(now[name] ?? '', lookedUp[name], missingNames.includes(name));
            field.row.dataset.tag = tag;
            field.tag.textContent = tag;
            // The extra rows show only while missing or filled in, so clearing the DOI shows them below everything else.
            if (EXTRA.includes(name)) field.row.hidden = tag === '';
        }
        if (yearNote) yearNote.textContent = now.issued === '' ? NO_YEAR_NOTE : '';

        const line = missingLine(missing.length);
        if (count.textContent !== line) count.textContent = line;
    }
    refresh();
    // One listener for every field. Assigning replaces the last review's, so they never pile up.
    reviewView.onchange = refresh;

    // Headings for the groups; "Fill in or leave open" is left out when nothing is missing.
    const parts: HTMLElement[] = [];
    for (const [heading, group] of [[GROUP_FILL_IN, fillIn], [GROUP_CHECK, check]] as const) {
        if (group.childElementCount === 0) continue;
        const h2 = document.createElement('h2');
        h2.textContent = heading;
        parts.push(h2, group);
    }

    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'back-button';
    back.textContent = BACK_TO_FIND;
    back.addEventListener('click', () => history.back());

    reviewView.append(h1, answerRegion, intro, count, ...parts, back);
    isOpen = true;
    goToReview();
}
