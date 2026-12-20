# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A website that formats references (citations) in APA 7, Cite Them Right Harvard, RMIT Harvard, MLA 9, Chicago 18 (notes-bibliography and author-date), Vancouver and IEEE.

## Repository Structure

```
docs/
  referencing-styles.md          # The spec: formatting rules for each style, with six sample sources
public/                          # Served to the browser
  index.html, style.css          # The page, with two views: "Find a source" and "Review details"
  csl/                           # CSL styles and locales. A patched style says so in a comment at the top
src/
  page/                          # The browser side: the two views
    find-screen.ts               # Handles the "Look up" click and choosing a match, and draws the answer
    review-screen.ts             # "Review details": the details of a journal article, a book, a chapter, a conference paper or a report in editable fields, how the reference reads, and Copy
    copy-reference.ts            # Puts the reference on the clipboard, as rich and plain text
    wording.ts                   # Every answer, label and error message the page shows
  details/                       # What a source has, and what the style still needs
    details.ts                   # The details, and RMIT Harvard's lists for a journal article, a book, a chapter, a conference paper and a report
    missing-details.ts           # Which required details are missing
    author-names.ts              # Reads the Authors field into people and organisations
    edition.ts                   # The number of an edition, from text such as "2nd ed."
  lookup/                        # The link classifier: from pasted text to a source type, or a failure
    classify.ts                  # Start here: ties the files below together
    read-input.ts, isbn.ts       # What was pasted (DOI, ISBN, web address, title)
    book-site.ts                 # Open Library and Google Books addresses are books
    records.ts                   # Asks a lookup service for a record, and reads it safely
    doi-lookup.ts                # Asks doi.org, DataCite and Crossref. Also gives the details of a journal article, a chapter, a conference paper or a report
    find-book.ts                 # The book a chapter is in: its title and editors, from Crossref
    conference-dates.ts          # A conference's dates as RMIT writes them, such as "3-5 November 2020"
    website-name.ts              # A report's website name, as RMIT shortens it, such as "RBA"
    isbn-lookup.ts               # Asks Open Library. Also gives a book's details
    doi-type.ts, page-tags.ts    # The source type from a DOI record or a page's tags
    source-type.ts               # The seven source types (named by their CSL type), flags and levels
    book-search.ts               # Title search: Open Library books
    article-search.ts            # Title search: Crossref articles and other works
  worker/                        # The Cloudflare Worker: reads a pasted web page for the classifier
    worker.ts                    # GET /api/read?url=... Sends back the page's tags or a failure, never its text
    read-page.ts                 # Fetches the page and follows its redirects
    collect-tags.ts              # Sorts the page's raw tags into the form page-tags.ts reads
    workers.d.ts                 # Hand-written types for Cloudflare's HTMLRewriter
  engine/                        # The formatting engine
    engine.ts                    # Wraps citeproc: one engine per style, renders reference lists
    reference.ts                 # From the details to one reference, as HTML and plain text, with a marker for each missing detail
    citeproc.d.ts                # Hand-written types for the citeproc calls used (citeproc ships none)
wrangler.jsonc                   # Cloudflare settings: the Worker, the public/ folder and the build command
README.md
```

## Stack

| Part | Choice |
|---|---|
| Language | TypeScript with no framework. Node must be able to strip the types: no `enum` or `namespace`, and `.ts` extensions on imports |
| Build | esbuild |
| Type check | `tsc --noEmit` |
| Tests | `node --test` |
| Engine | CSL styles rendered by citeproc-js 2.4.63 (pinned) |
| Hosting | Cloudflare Workers with static assets |

Packages are pinned to exact versions. Beyond citeproc, there are only typescript, esbuild and `@types/node` (for type-checking tests).

```
npm install      # once
npm run check    # type check (tsc --noEmit)
npm test         # node --test on local
npm run build    # esbuild bundles to public/app.js (the page) and dist/engine.js, both git-ignored
npx wrangler@4.169.1 dev    # build, then run the page and the Worker locally
```

## The spec: docs/referencing-styles.md

It holds the formatting rules for each style, plus a short survey of other styles.

Read its marks before implementing a rule:

- ✅ was checked against an official source or a maintained CSL style.
- ⚠️ is doubtful or disputed.
- **Unmarked was not individually checked.** This still covers most of Cite Them Right (its official site is paywalled) and parts of MLA 9.

Check anything without a ✅ against the style's own authority first, and see "Open questions" at the end of the doc. When a rule is confirmed, update its mark.

Every style formats the same six fictional sources (S1–S6). The entries were constructed from the rules, not copied from style guides, so an entry is only as reliable as the rules behind it. Don't use one as a test's expected output until those rules are confirmed.

## Design constraints

- **The engine is CSL**, chosen after two spikes. Build one engine per style and reuse it. Building one takes about 0.5 s for APA or Chicago, while rendering takes milliseconds.
- **Always give citeproc the en-US locale** as well as the style's own. It loads en-US first and falls back to it for any term the other locale lacks.
- **CSL doesn't flag missing details.**
  - Gaps show only through placeholder values, so the app keeps its own list of the details each style needs for each source type.
  - Filling every empty field creates false gaps.
  - A placeholder shows only if the style's layout prints that detail.
- **citeproc remembers a source by its id.** `engine.ts` empties its list before each render, or a changed source would keep its old text.
- **The RMIT style prints nothing for a missing year.** The app supplies the style's own wording ("n.d.") from its list of needs.
- **citeproc swaps quote marks**, straight for curly and double for single. `reference.ts` hides them while it renders, because RMIT's guide uses straight ones.
- **Never put a reference in the page with `innerHTML`.** Parse it and copy only the tags the app allows, because its text can come from a lookup.
- **Placeholder markers contain no letters**, for example `⟦3⟧`. Styles change the case of text: APA re-cased a placeholder made of letters.
- **The app supplies short titles and journal abbreviations.** citeproc doesn't shorten titles for Chicago short notes or abbreviate journal names for IEEE.
- **Sources not cited in the text drop out of the reference list** unless the app registers them separately.
- **Don't use the published `rmit-university-harvard.csl` unpatched.** It follows superseded rules. The live RMIT Easy Cite guide is the authority.
- **A chapter's DOI record can name the series as the book title**, and rarely names the editors. With an ISSN, its `container-title` is the series. Take both from the book's own record, found by the ISBN.
- **"Harvard" is not one style.** Cite Them Right and RMIT Harvard differ in "et al." thresholds, author names, page locators and DOI format. Keep them as separate named styles.
- **Chicago 17 and 18 have different author limits**, so the edition is part of the style's identity.
- **Two maintained styles lag their guides.** The app follows the IEEE Reference Guide V 3.28.2025 and Cite Them Right's 13th edition (2025). `ieee.csl` and `harvard-cite-them-right.csl` target older editions, so patch both.
- **doi.org's CSL-JSON isn't ready to render.** For a Crossref DOI, its `type` is Crossref's own id, such as `journal-article`. For a DataCite DOI, the type is lossy: a book chapter comes back as `article`. Map the type to a source type and a real CSL type before rendering.
- **One source can need several strings.** Chicago notes-bibliography needs a full note, a short note and a bibliography entry, with different punctuation in each.
- **In-text output depends on the whole document, not one source.** Vancouver and IEEE number sources by first citation. Author-date a/b suffixes depend on the full reference list.
- **Some rules vary by institution or journal**, such as Vancouver's author limit and number format, and Cite Them Right's reference-list "et al.". The doc says which should be settings.
- **Never invent missing metadata** (place, publisher, month). Omit it or use the style's own placeholder.
