// The seven Source types, named by their CSL type (design doc table 4.7 is the identity).
// The APA conference-paper exception is a render-time rule, so it is not here.
export type SourceType = 'article-journal' | 'book' | 'chapter' | 'paper-conference' | 'report' | 'article-newspaper' | 'webpage';

// What the app says it was unsure about or had to stretch. Omitted when there is nothing to say.
export type Flag =
    | 'preprint' | 'thesis' | 'standard' | 'dataset' | 'database' | 'software'
    | 'container' | 'whole-volume' | 'reference-entry' | 'part' | 'ambiguous'
    | 'poster' | 'presentation' | 'no-closer-type' | 'unknown-type' | 'two-kinds' | 'fallback';

// high = DOI or ISBN record, medium = strong tag or specific type, low = weak clue,
// fallback = could not tell (design doc section 5).
export type Level = 'high' | 'medium' | 'low' | 'fallback';

export type Classification = { type: SourceType; level: Level; flag?: Flag };
