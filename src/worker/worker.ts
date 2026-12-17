import { collectTags } from './collect-tags.ts';
import type { PageTags } from '../lookup/page-tags.ts';
import { readPage } from './read-page.ts';
import type { Failure } from '../lookup/source-type.ts';

const MAX_URL_LENGTH = 2048;
const MAX_HEAD_BYTES = 512 * 1024; // safety cap for a page with no <body>

// Every answer is JSON and never cached. Only tags and failures go out, never page text,
// so the Worker cannot be used as an open proxy.
const answer = (body: { tags: PageTags } | { failure: Failure } | { error: string }, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// Reads only the <head>, then stops: every <meta> we use sits there, and stopping early saves CPU time.
async function readHead(response: Response): Promise<{ metas: [string, string][]; jsonLd: string[] }> {
    const metas: [string, string][] = [];
    const jsonLd: string[] = [];
    let headDone = false;
    let block = '';

    // A handler can still fire for tags in the same chunk after <body> starts, so each one checks headDone.
    const rewriter = new HTMLRewriter()
        .on('meta', {
            element(el) {
                if (headDone) return;

                const name = el.getAttribute('name') ?? el.getAttribute('property');
                const content = el.getAttribute('content');
                
                if (name !== null && content !== null) metas.push([name, content]);
            },
        })
        .on('script[type="application/ld+json"]', {
            text(chunk) {
                if (headDone) return;

                block += chunk.text;

                if (chunk.lastInTextNode) {
                    jsonLd.push(block);
                    block = '';
                }
            },
        })
        .on('body', {
            element() {
                headDone = true;
            },
        });

    const reader = rewriter.transform(response).body?.getReader();
    if (reader) {
        let bytes = 0;
        while (!headDone && bytes < MAX_HEAD_BYTES) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
        }
        await reader.cancel();
    }
    return { metas, jsonLd };
}

export default {
    async fetch(request: Request): Promise<Response> {
        const { pathname, searchParams } = new URL(request.url);
        if (request.method !== 'GET' || pathname !== '/api/read') return answer({ error: 'not-found' }, 404);

        const url = searchParams.get('url');

        if (!url || url.length > MAX_URL_LENGTH) return answer({ error: 'bad-request' }, 400);

        // Never read our own site: a link to /api/read would make the Worker call itself over and over.
        if (URL.canParse(url) && new URL(url).host === new URL(request.url).host) return answer({ failure: 'blocked' });

        try {
            const page = await readPage(url);
            if (!(page instanceof Response)) return answer(page);

            // PDFs and other files are not read.
            if (!(page.headers.get('Content-Type') ?? '').includes('html')) {
                await page.body?.cancel();
                return answer({ failure: 'blocked' });
            }
            const { metas, jsonLd } = await readHead(page);
            return answer({ tags: collectTags(metas, jsonLd) });
        } catch {
            return answer({ failure: 'unavailable' });
        }
    },
};
