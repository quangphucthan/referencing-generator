// The Review view: the details of a journal article, a book, a chapter, a conference paper or a report in fields the user can correct.
// It is a second view in the same page. The address decides which view shows: "#review" shows
// Review (when one is open), anything else shows Find, so the browser's Back and Forward work.
import { RMIT_NEEDS, RMIT_GOVERNMENT_REPORT } from '../details/details.ts';
import type { DetailName, Details, Needs, RequiredDetail } from '../details/details.ts';
import { createEngine } from '../engine/engine.ts';
import type { RenderEngine } from '../engine/engine.ts';
import { missingDetails } from '../details/missing-details.ts';
import { readAuthors } from '../details/author-names.ts';
import { renderReference, fillGaps } from '../engine/reference.ts';
import type { Reference } from '../engine/reference.ts';
import { copyReference } from './copy-reference.ts';
import { LOOKUP_TIMEOUT_MS } from '../lookup/source-type.ts';
import type { SourceType } from '../lookup/source-type.ts';
import {
    fieldTag, missingLine, REVIEW_HEADING, REVIEW_PAGE_TITLE, REVIEW_INTRO, GROUP_FILL_IN, GROUP_CHECK,
    fieldLabel, fieldHint, SUGGESTED_NAMES_NOTE, NO_YEAR_NOTE, BACK_TO_FIND, PREVIEW_HEADING, STYLE_NAME, PREVIEW_LOADING, PREVIEW_FAILED,
    gapWords, gapName, organisationNote, COPY_BUTTON, COPY_FAILED, copyCaveat, copiedLine, NO_EDITORS, NOT_APPLICABLE, GOVERNMENT_REPORT,
} from './wording.ts';
import type { Answer, WordsType } from './wording.ts';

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
    // The cursor goes to the view's heading, or on Find to the chosen match, so Back lands where the user was.
    const chosenMatch = review ? null : findView.querySelector<HTMLElement>('[aria-current="true"]');
    const heading = (review ? reviewView : findView).querySelector('h1');
    (chosenMatch ?? heading)?.focus();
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

const SHORT: DetailName[] = ['volume', 'issue', 'page'];
const TALL: Partial<Record<DetailName, number>> = { author: 3, title: 2, editor: 2 }; // these are textareas, with this many rows

// The engine is loaded once and kept, so the style files are fetched the first time Review opens.
// A failed load is forgotten (see drawPreview), so the next change to a field tries again.
let engineLoad: Promise<RenderEngine> | undefined;

async function fetchText(file: string): Promise<string> {
    const response = await fetch(`/csl/${file}`, { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response.text();
}

function loadEngine(): Promise<RenderEngine> {
    engineLoad ??= Promise.all([fetchText('rmit-harvard.csl'), fetchText('locales-en-GB.xml'), fetchText('locales-en-US.xml')])
        .then(([style, enGB, enUS]) => createEngine(style, { 'en-GB': enGB, 'en-US': enUS }));
    return engineLoad;
}

type GapInfo = { name: DetailName; words: string }; // the detail whose field a Gap goes to, and the words it shows
type Field = { input: HTMLInputElement | HTMLTextAreaElement; row: HTMLElement; tag: HTMLElement };

// A tick box and its label. The label holds the box, so the box is named by its own words and not by the field's label.
function tickBoxWithLabel(id: string, words: string): { box: HTMLInputElement; label: HTMLLabelElement } {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = id;
    const label = document.createElement('label');
    label.className = 'tick-label';
    label.append(box, words);
    return { box, label };
}

// Builds the fields once, then goes to Review. Typed values stay while the user goes back and returns,
// because the fields stay in the page. After this, only the tags, the notes, the count, the extra rows and the preview change.
export function openReview(answer: Answer, type: SourceType, lookedUp: Details): void {
    // Only types with details reach here, so a missing list is a mistake in the code, not something to guess around.
    const list = RMIT_NEEDS[type];
    if (list === undefined) throw new Error(`No RMIT Harvard list for source type "${type}"`);
    const needs: Needs = list; // the declared type, so the functions below need no check
    reviewView.replaceChildren();

    const h1 = document.createElement('h1');
    h1.tabIndex = -1;
    h1.textContent = REVIEW_HEADING;
    const answerRegion = document.createElement('div');
    drawAnswer(answerRegion, answer, 'review-message');
    const intro = document.createElement('p');
    intro.textContent = REVIEW_INTRO;

    // "How it reads now". It is built before the first refresh, which starts drawing the reference.
    const preview = document.createElement('section');
    preview.className = 'preview';
    const previewHeading = document.createElement('h2');
    previewHeading.textContent = PREVIEW_HEADING;
    const caption = document.createElement('p');
    caption.className = 'hint';
    caption.textContent = STYLE_NAME;
    const referenceBox = document.createElement('div');
    referenceBox.textContent = PREVIEW_LOADING;

    // Below the reference box, because drawPreview replaces the box's children. The caveat and the status
    // line stay in the page, empty when unused: an empty paragraph takes no room, and a live region must stay in the tree.
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.hidden = true; // nothing to copy until a drawing succeeds
    copyButton.textContent = COPY_BUTTON;
    copyButton.className = 'copy-button';
    copyButton.setAttribute('aria-describedby', 'review-copy-caveat');
    const caveat = document.createElement('p');
    caveat.id = 'review-copy-caveat';
    const copyStatus = document.createElement('p');
    copyStatus.className = 'hint';
    copyStatus.setAttribute('role', 'status');
    preview.append(previewHeading, caption, referenceBox, copyButton, caveat, copyStatus);

    // The last reference drawn, with its Gaps filled in and how many there were. It is made in the same
    // step that redraws the box, so the click can write it at once: Safari may refuse a write that comes after other waiting.
    let copyable: (Reference & { gaps: number }) | undefined;

    // A live region for the count. It is never display: none, or screen readers would not announce it.
    const count = document.createElement('p');
    count.setAttribute('role', 'status');

    // The groups are fixed now. A field does not jump to another group when it is filled in.
    const missingAtStart = missingDetails(lookedUp, needs).flat();
    const fillIn = document.createElement('section');
    const check = document.createElement('section');
    const fields = new Map<DetailName, Field>();
    let yearNote: HTMLElement | undefined;
    const notes = new Map<DetailName, HTMLElement>(); // the organisation notes, for Authors and Editors
    let tickBox: HTMLInputElement | undefined; // under Editors: this book has no editors
    let noEditorsLabel: HTMLLabelElement | undefined;
    let governmentBox: HTMLInputElement | undefined; // under a report's website name: this is a government report
    let publisherLabel: HTMLLabelElement | undefined; // its words change with the box
    let publisherHint: HTMLElement | undefined;
    let shortFields: HTMLElement | undefined;

    for (const name of needs.fields) {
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
        label.textContent = fieldLabel(name, needs.type);
        const tag = document.createElement('span');
        tag.className = 'tag';
        tag.id = `review-${name}-tag`;
        const labelLine = document.createElement('div');
        labelLine.className = 'label-line';
        labelLine.append(label, tag);
        row.append(labelLine);

        // The tag, the hint and the year note all describe the field.
        const described = [tag.id];
        const hint = fieldHint(name, needs.type);
        if (hint !== undefined) {
            const p = document.createElement('p');
            p.className = 'hint';
            p.id = `review-${name}-hint`;
            p.textContent = hint;
            row.append(p);
            described.push(p.id);
            if (name === 'publisher') publisherHint = p;
        }
        if (name === 'publisher') publisherLabel = label;
        if (name === 'issued') {
            yearNote = document.createElement('p');
            yearNote.className = 'hint';
            yearNote.id = 'review-issued-note';
            row.append(yearNote);
            described.push(yearNote.id);
        }
        if (name === 'author' || name === 'editor') {
            const p = document.createElement('p');
            p.className = 'hint';
            p.id = `review-${name}-note`;
            row.append(p);
            described.push(p.id);
            notes.set(name, p);
        }
        input.setAttribute('aria-describedby', described.join(' '));
        row.append(input);
        if (name === 'editor') {
            const { box, label: boxLabel } = tickBoxWithLabel('review-no-editors', NO_EDITORS);
            tickBox = box;
            row.append(boxLabel);
            noEditorsLabel = boxLabel;
            // As soon as a name is typed, not when the user leaves the field: pressing Tab would move the
            // cursor to the box just as it hides, and the cursor would be lost.
            input.addEventListener('input', () => { boxLabel.hidden = readAuthors(input.value).length > 0; });
        }
        if (name === 'publisher' && needs.type === 'report') {
            const { box, label: boxLabel } = tickBoxWithLabel('review-government', GOVERNMENT_REPORT);
            governmentBox = box;
            row.append(boxLabel);
        }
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

    // Copies the reference's nodes into the preview. Text goes in as text, I, B, SUP and SUB as new
    // elements without attributes, and any other element as its contents only. A marker becomes a Gap.
    function copyNodes(parent: Node, gaps: GapInfo[]): Node[] {
        return [...parent.childNodes].flatMap((node): Node[] => {
            if (node.nodeType === Node.TEXT_NODE) {
                // Splitting on a pattern with a group puts the markers' numbers at the odd places.
                return (node.textContent ?? '').split(/⟦(\d+)⟧/).flatMap((part, i): Node[] => {
                    if (i % 2 === 0) return [document.createTextNode(part)];
                    const { name, words } = gaps[Number(part) - 1]; // typed brackets were stripped, so every marker has its gap
                    const gap = document.createElement('button');
                    gap.type = 'button';
                    gap.className = 'gap';
                    gap.setAttribute('aria-label', gapName(words, Number(part)));
                    const number = document.createElement('span');
                    number.className = 'gap-number';
                    number.textContent = part;
                    gap.append(words, number);
                    gap.addEventListener('click', () => fields.get(name)?.input.focus());
                    return [gap];
                });
            }
            if (!(node instanceof Element)) return [];
            const children = copyNodes(node, gaps);
            if (!['I', 'B', 'SUP', 'SUB'].includes(node.tagName)) return children;
            const copy = document.createElement(node.tagName.toLowerCase());
            copy.append(...children);
            return [copy];
        });
    }

    // DOMParser runs no scripts and loads no images. Any error leaves the fields working.
    async function drawPreview(now: Details, missing: RequiredDetail[], listed: Needs, wordsType: WordsType): Promise<void> {
        try {
            const engine = await loadEngine();
            const reference = renderReference(engine, now, listed);
            const parsed = new DOMParser().parseFromString(reference.html, 'text/html');
            // One Gap per missing entry, in order. A group such as page and number shows its first detail.
            const gaps = missing.map((entry): GapInfo => {
                const name = Array.isArray(entry) ? entry[0] : entry;
                return { name, words: gapWords(name, wordsType) };
            });
            const words = gaps.map((gap) => gap.words);
            referenceBox.replaceChildren(...copyNodes(parsed.body, gaps));
            referenceBox.className = 'reference'; // only the reference itself is set in the serif

            // A reference that changed makes the last "Copied" out of date. This runs on every change, even when it did not.
            const filled = fillGaps(reference, words);
            if (filled.html !== copyable?.html) copyStatus.textContent = '';
            copyable = { ...filled, gaps: words.length };
            copyButton.hidden = false;
            caveat.textContent = copyCaveat(words);
        } catch (error) {
            console.error('Error while drawing the reference:', error);
            engineLoad = undefined;
            referenceBox.className = '';
            referenceBox.replaceChildren(PREVIEW_FAILED);
            copyable = undefined;
            copyButton.hidden = true;
            caveat.textContent = '';
            copyStatus.textContent = '';
        }
    }

    // Reads every field, asks which details are missing now, and updates the words around the fields.
    function refresh(): void {
        const now: Details = {};
        for (const [name, field] of fields) now[name] = field.input.value.trim(); // only spaces is empty
        if (readAuthors(now.author ?? '').length === 0) now.author = ''; // a lone ";" holds no name
        if (now.editor !== undefined && readAuthors(now.editor).length === 0) now.editor = ''; // a lone ";" holds no name
        // A ticked box means no editors, but only while the field is empty. Then Editors is not needed for this review.
        const noEditors = tickBox?.checked === true && now.editor === '';
        // A report is a government's while its box is ticked. Otherwise the government's name is hidden and read as empty.
        const government = governmentBox?.checked === true;
        const wordsType: WordsType = government ? 'government-report' : needs.type;
        if (needs.type === 'report') {
            const place = fields.get('publisher-place');
            if (place) place.row.hidden = !government;
            if (!government) now['publisher-place'] = '';
            if (publisherLabel) publisherLabel.textContent = fieldLabel('publisher', wordsType);
            if (publisherHint) publisherHint.textContent = fieldHint('publisher', wordsType) ?? '';
        }
        const base = government ? RMIT_GOVERNMENT_REPORT : needs;
        const current: Needs = noEditors ? { ...base, required: base.required.filter((detail) => detail !== 'editor') } : base;
        const missing = missingDetails(now, current);
        const missingNames = missing.flat();

        let authorTag = '';
        for (const [name, field] of fields) {
            const isMissing = missingNames.includes(name);
            // Three looked-up details are always the app's guess: a book's authors turned round (Open Library has
            // no family names), a conference paper's city cut from its place, and a report's website name.
            // ponytail: decided by type here. Once books can also come from a DOI, the lookup must say which it guessed.
            const suggested = (needs.type === 'book' && name === 'author') || (needs.type === 'paper-conference' && name === 'event-place')
                || (needs.type === 'report' && name === 'publisher');
            const tag = name === 'editor' && noEditors ? NOT_APPLICABLE : fieldTag(now[name] ?? '', lookedUp[name], isMissing, suggested);
            if (name === 'author') authorTag = tag;
            field.row.dataset.tag = tag;
            // A missing detail's tag carries its Gap's number. Pages and Article number share one.
            const gapNumber = missing.findIndex((entry) => [entry].flat().includes(name)) + 1;
            field.tag.textContent = isMissing ? `${gapNumber} ${tag}` : tag;
            // A row that is needed only without another detail shows while missing or filled in. One that started
            // in "Fill in or leave open" never hides, or its group would be left with only a heading.
            if (needs.notRequiredWhen[name] !== undefined && !missingAtStart.includes(name)) field.row.hidden = tag === '';
        }
        if (yearNote) yearNote.textContent = needs.statedAbsence.issued !== undefined && now.issued === '' ? NO_YEAR_NOTE : '';

        // The box shows only while Editors is empty. With names in the field it is hidden and ignored.
        if (noEditorsLabel) noEditorsLabel.hidden = now.editor !== '';

        // Names read as organisations, except the ones the lookup itself gave as organisations.
        const organisations = (text: string) => readAuthors(text).flatMap((name) => 'literal' in name ? [name.literal] : []);
        for (const [name, note] of notes) {
            const looked = organisations(lookedUp[name] ?? '');
            const typed = organisations(now[name] ?? '').filter((organisation) => !looked.includes(organisation));
            if (name === 'author' && authorTag === 'Suggested') note.textContent = SUGGESTED_NAMES_NOTE;
            else note.textContent = typed.length === 0 ? '' : organisationNote(typed);
        }

        const line = missingLine(missing.length);
        if (count.textContent !== line) count.textContent = line;

        // Not awaited: the tags and the count never wait for the network. drawPreview catches its own errors.
        drawPreview(now, missing, current, wordsType);
    }
    refresh();

    copyButton.addEventListener('click', async () => {
        const copied = copyable;
        if (copied === undefined) return;
        copyStatus.textContent = ''; // empty, then fill, so a second copy is announced again
        const ok = await copyReference(copied.html, copied.text); // the first thing awaited
        copyStatus.textContent = ok ? copiedLine(copied.gaps) : COPY_FAILED;
    });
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

    // The form column is one block, so from 1200 px wide the preview can sit beside it.
    const form = document.createElement('div');
    form.className = 'review-form';
    form.append(h1, answerRegion, intro, count, ...parts);
    reviewView.append(form, preview, back);
    isOpen = true;
    goToReview();
}
