// The browser side of the first screen: the paste box and the answer under it.
// esbuild bundles this file into public/app.js, which index.html loads.
import { classify } from './classify.ts';
import type { Outcome } from './classify.ts';
import {
    describe, matchCount, matchLine, EMPTY_ANSWER, ERROR_ANSWER, LOOKING_UP,
    LIST_HEADING, BOOKS_HEADING, ARTICLES_HEADING, NO_BOOKS, NO_ARTICLES, BOOKS_FAILED, ARTICLES_FAILED, NOT_HERE, BACK_BUTTON, REVIEW_BUTTON,
} from './wording.ts';
import type { Answer } from './wording.ts';
import { closeReview, drawAnswer, goToReview, openReview } from './review-screen.ts';
import type { Details } from './details.ts';
import type { Match, SearchResult } from './source-type.ts';

// The page already has these elements (see public/index.html). We find them once, at the start.
const form = document.getElementById('find-form') as HTMLFormElement;
const input = document.getElementById('source-input') as HTMLInputElement;
const answerRegion = document.getElementById('answer') as HTMLElement;
const matchesRegion = document.getElementById('matches') as HTMLElement;

const HINT_ID = 'source-hint';
const MESSAGE_ID = 'answer-message';

// "State" is what the screen should show right now. There are five possibilities, and the
// `kind` word tells them apart. Only `render` turns a state into what is on the page.
type State =
    | { kind: 'idle' }
    | { kind: 'looking' }
    // `details` is set after a lookup that gave a journal article: Find then offers the Review view.
    | { kind: 'answer'; answer: Answer; details?: Details }
    // The list of matches for a title. After "Back", `focus` is the match the user had chosen.
    | { kind: 'list'; outcome: Outcome; focus?: Match }
    // One match chosen. `outcome` still holds the whole list, so "Back" needs no new search.
    | { kind: 'chosen'; outcome: Outcome; match: Match };

// One group of the list: a heading, then a button per match, or the words for an empty or failed search.
function drawGroup(state: Extract<State, { kind: 'list' }>, heading: string, found: SearchResult, empty: string, failed: string): void {
    const h3 = document.createElement('h3');
    h3.textContent = heading;
    matchesRegion.append(h3);

    if (!Array.isArray(found) || found.length === 0) {
        const p = document.createElement('p');
        p.textContent = 'failure' in found ? failed : empty;
        matchesRegion.append(p);
        return;
    }

    const ul = document.createElement('ul');
    let focusTarget: HTMLButtonElement | undefined;
    for (const match of found) {
        const button = document.createElement('button');
        // type="button" so it never submits the form.
        button.type = 'button';
        button.className = 'match-button';
        const title = document.createElement('span');
        title.className = 'match-title';
        title.textContent = match.title;
        button.append(title);
        const line = matchLine(match);
        if (line !== '') {
            const detail = document.createElement('span');
            detail.className = 'match-detail';
            detail.textContent = line;
            button.append(detail);
        }
        button.addEventListener('click', () => render({ kind: 'chosen', outcome: state.outcome, match }));
        if (state.focus === match) focusTarget = button;
        const li = document.createElement('li');
        li.append(button);
        ul.append(li);
    }
    matchesRegion.append(ul);
    focusTarget?.focus(); // focus() only works once the button is on the page
}

// Draws a state. It touches only the two regions under the button and two attributes on the input, so
// whatever the user is typing, and where the cursor is, stay exactly as they were.
function render(state: State): void {
    // replaceChildren() with no arguments removes everything inside the region.
    answerRegion.replaceChildren();
    matchesRegion.replaceChildren();
    input.removeAttribute('aria-invalid');
    input.setAttribute('aria-describedby', HINT_ID);

    if (state.kind === 'idle') return;

    // textContent puts text in as plain text, never as HTML, so pasted text cannot run as code.
    if (state.kind === 'looking') {
        const p = document.createElement('p');
        p.textContent = LOOKING_UP;
        answerRegion.append(p);
        return;
    }

    // The list and the chosen match are drawn in two places: the answer words here, the rest in #matches.
    let answer: Answer;
    if (state.kind === 'answer') {
        answer = state.answer;
    } else if (state.kind === 'list') {
        answer = describe(state.outcome);
    } else {
        // No new request: the search already gave us the match's source type.
        answer = describe({ input: state.outcome.input, chosen: state.match });
    }

    drawAnswer(answerRegion, answer, MESSAGE_ID);

    // Mark the field only when the typed text is the problem. Focus stays where it is.
    if (answer.fieldInvalid) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', `${HINT_ID} ${MESSAGE_ID}`);
    }

    if (state.kind === 'answer' && state.details !== undefined) {
        const review = document.createElement('button');
        review.type = 'button';
        review.className = 'review-button';
        review.textContent = REVIEW_BUTTON;
        review.addEventListener('click', goToReview);
        matchesRegion.append(review);
    } else if (state.kind === 'list') {
        const heading = document.createElement('h2');
        heading.textContent = LIST_HEADING;
        matchesRegion.append(heading);
        const { books, articles } = state.outcome.matches ?? {};
        drawGroup(state, BOOKS_HEADING, books ?? [], NO_BOOKS, BOOKS_FAILED);
        drawGroup(state, ARTICLES_HEADING, articles ?? [], NO_ARTICLES, ARTICLES_FAILED);
        const notHere = document.createElement('p');
        notHere.textContent = NOT_HERE;
        matchesRegion.append(notHere);
    } else if (state.kind === 'chosen') {
        // The clicked button is gone, so the cursor goes to this one. "Back" redraws the list
        // from the saved Outcome and puts the cursor on the match that was chosen.
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'back-button';
        back.textContent = BACK_BUTTON;
        back.addEventListener('click', () => render({ kind: 'list', outcome: state.outcome, focus: state.match }));
        matchesRegion.append(back);
        back.focus();
    }
}

// Counts the lookups started. A title search can take 10 seconds, so the user may start another
// meanwhile; the older one must not draw over the newer. Each lookup remembers its number and
// stops if the counter has moved on. Choosing a match and going back use no network and are
// instant, and while a lookup runs "Looking up..." has cleared #matches, so no match button or
// Back button exists then: they need no check and never touch the counter.
let latest = 0;

// Runs when the form is submitted (the button, or Enter in the box).
// `async` lets us use `await` to wait for the lookup without freezing the page.
async function onSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();

    const mine = ++latest; // even an empty submit retires a lookup that is still running
    closeReview(); // the fields of an open review must not be replaced while someone types in them
    const text = input.value.trim();

    if (text === '') {
        render({ kind: 'answer', answer: EMPTY_ANSWER });
        return;
    }
    
    render({ kind: 'looking' });
    
    try {
        const outcome = await classify(text);
        if (mine !== latest) return; // a newer lookup has started
        // A title with matches shows the list; anything else, including a title with no matches, shows its answer.
        if (matchCount(outcome) > 0) {
            render({ kind: 'list', outcome });
        } else {
            const answer = describe(outcome);
            const details = outcome.result && 'details' in outcome.result ? outcome.result.details : undefined;
            render({ kind: 'answer', answer, details });
            if (details !== undefined) openReview(answer, details);
        }
    } catch (error) {
        if (mine !== latest) return;
        console.error('Error during classification:', error);
        render({ kind: 'answer', answer: ERROR_ANSWER });
    }
}

// An event listener: when the form is submitted, the browser calls onSubmit.
form.addEventListener('submit', onSubmit);

render({ kind: 'idle' });
