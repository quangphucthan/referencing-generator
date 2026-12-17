// Cloudflare's HTMLRewriter, declared only for the calls worker.ts uses.
// No import or export here, so these stay global.

interface RewriterElement {
    getAttribute(name: string): string | null;
}
interface RewriterText {
    text: string;
    lastInTextNode: boolean;
}
interface RewriterHandlers {
    element?(element: RewriterElement): void;
    text?(text: RewriterText): void;
}
declare class HTMLRewriter {
    on(selector: string, handlers: RewriterHandlers): HTMLRewriter;
    transform(response: Response): Response;
}
