# referencing-generator

A website that formats references in APA 7, Cite Them Right Harvard, RMIT Harvard, MLA 9, Chicago 18 (notes-bibliography and author-date), Vancouver and IEEE.

**Status:** early. The "Find a source" page works out what kind of source a DOI, ISBN, web address or title points to, and the formatting engine renders reference lists in RMIT Harvard. The two are not connected yet. The formatting rules are in [docs/referencing-styles.md](docs/referencing-styles.md).

## Run it

Needs Node 25 or later.

```
npm install
npm run check    # type check
npm test
npm run build
```
