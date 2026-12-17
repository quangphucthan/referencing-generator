import { LOOKUP_TIMEOUT_MS } from '../lookup/source-type.ts';
import type { Failure } from '../lookup/source-type.ts';

// Sent with every request, so sites can see who is reading their page.
export const USER_AGENT = 'Mozilla/5.0 (compatible; referencing-generator/0.1)';

// Fetches a web page for the Worker, following its redirects ourselves instead of letting
// fetch do it, so we can count them and check each one (design doc section 6).
// Gives back the final Response (its body is not read yet), or a failure.

export async function readPage(url: string): Promise<Response | { failure: Failure }> {
    let currentUrl: string;

    try {
        currentUrl = new URL(url).toString();
    } catch {
        return { failure: 'blocked' };
    }

    const signal = AbortSignal.timeout(LOOKUP_TIMEOUT_MS);
    let redirects = 0;

    while (redirects <= 5) {
        if (!currentUrl.startsWith('http:') && !currentUrl.startsWith('https:')) return { failure: 'blocked' };
        if (currentUrl.length > 2048) return { failure: 'blocked' };

        let response: Response;
        try {
            response = await fetch(currentUrl, { redirect: 'manual', headers: { 'User-Agent': USER_AGENT }, signal });
        } catch (e) {
            if (e instanceof Error && e.name === 'TimeoutError') return { failure: 'timeout' };
            return { failure: 'unavailable' };
        }

        if (response.status >= 200 && response.status < 300) return response;

        if ([301, 302, 303, 307, 308].includes(response.status)) {
            const location = response.headers.get('Location');

            // If the redirect has no Location header, or the Location is not a valid URL, or it is not http: or https:, then block it
            if (!location) return { failure: 'blocked' };

            // Check that the new URL is valid and allowed. If not, drop
            if (!URL.canParse(location, currentUrl)) return { failure: 'blocked' };

            currentUrl = new URL(location, currentUrl).toString();

            redirects++;
            continue;
        }

        return { failure: 'blocked' };
    }

    return { failure: 'too-many-redirects' };
}
