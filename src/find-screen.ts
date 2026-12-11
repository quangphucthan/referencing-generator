// The browser side of the first screen: the paste box and the answer under it.
// esbuild bundles this file into public/app.js, which index.html loads.
import { classify } from './classify.ts';
import { describe, EMPTY_ANSWER, ERROR_ANSWER, LOOKING_UP } from './wording.ts';
import type { Answer } from './wording.ts';

// The page already has these elements (see public/index.html). We find them once, at the start.
const form = document.getElementById('find-form') as HTMLFormElement;
const input = document.getElementById('source-input') as HTMLInputElement;
const answerRegion = document.getElementById('answer') as HTMLElement;

const HINT_ID = 'source-hint';
const MESSAGE_ID = 'answer-message';

// "State" is what the screen should show right now. There are three possibilities, and the
// `kind` word tells them apart. Only `render` turns a state into what is on the page.
type State =
    | { kind: 'idle' }
    | { kind: 'looking' }
    | { kind: 'answer'; answer: Answer };

// Draws a state. It touches only the answer region and two attributes on the input, so
// whatever the user is typing, and where the cursor is, stay exactly as they were.
function render(state: State): void {
    // replaceChildren() with no arguments removes everything inside the region.
    answerRegion.replaceChildren();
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

    const { answer } = state;
    if (answer.readAs !== undefined) {
        const readAs = document.createElement('p');
        readAs.className = 'read-as';
        readAs.textContent = answer.readAs;
        answerRegion.append(readAs);
    }

    // The Notice is the bar with the message beside it.
    const notice = document.createElement('div');
    notice.id = MESSAGE_ID;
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
    answerRegion.append(notice);

    // Mark the field only when the typed text is the problem. Focus stays where it is.
    if (answer.fieldInvalid) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', `${HINT_ID} ${MESSAGE_ID}`);
    }
}

// Runs when the form is submitted (the button, or Enter in the box).
// `async` lets us use `await` to wait for the lookup without freezing the page.
async function onSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();

    const text = input.value.trim();

    if (text === '') {
        render({ kind: 'answer', answer: EMPTY_ANSWER });
        return;
    }
    
    render({ kind: 'looking' });
    
    try {
        const outcome = await classify(text);
        render({ kind: 'answer', answer: describe(outcome) });
    } catch (error) {
        console.error('Error during classification:', error);
        render({ kind: 'answer', answer: ERROR_ANSWER });
    }
}

// An event listener: when the form is submitted, the browser calls onSubmit.
form.addEventListener('submit', onSubmit);

render({ kind: 'idle' });
