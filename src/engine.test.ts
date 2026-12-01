import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine } from './engine.ts';
import type { CslItem } from './engine.ts';

// Built once for the whole file: it takes about 0.5 s.
const read = (file: string) => readFileSync(new URL(`../public/csl/${file}`, import.meta.url), 'utf8');
const engine = createEngine(read('rmit-harvard.csl'), {
  'en-GB': read('locales-en-GB.xml'),
  'en-US': read('locales-en-US.xml'),
});

// Both are examples from RMIT's own guide.
const day: CslItem = { id: 'day2018', type: 'book', author: [{ family: 'Day', given: 'T.' }], issued: { 'date-parts': [[2018]] }, title: 'Success in academic writing', edition: '2', publisher: 'Palgrave', 'publisher-place': 'Basingstoke' };
const deegan: CslItem = { id: 'deegan2019', type: 'book', author: [{ family: 'Deegan', given: 'C.' }], issued: { 'date-parts': [[2019]] }, title: 'An introduction to accounting: accountability in organisations and society', publisher: 'Cengage Learning Australia', 'publisher-place': 'Southbank' };

test('book with edition', () => {
  const [entry] = engine.renderBibliography([day]);
  assert.equal(entry?.text, 'Day T (2018) Success in academic writing, 2nd edn, Palgrave, Basingstoke.');
  assert.equal(entry?.html, '<div class="csl-entry">Day T (2018) <i>Success in academic writing</i>, 2nd edn, Palgrave, Basingstoke.</div>');
});

test('book without edition', () => {
  const [entry] = engine.renderBibliography([deegan]);
  assert.equal(entry?.text, 'Deegan C (2019) An introduction to accounting: accountability in organisations and society, Cengage Learning Australia, Southbank.');
});

test('reuse: sorted by author, and a later call returns only its own items', () => {
  const two = engine.renderBibliography([deegan, day]);
  assert.deepEqual(two.map((e) => e.id), ['day2018', 'deegan2019']);
  const one = engine.renderBibliography([deegan]);
  assert.deepEqual(one.map((e) => e.id), ['deegan2019']);
});
