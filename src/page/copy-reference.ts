// Puts the reference on the clipboard in two versions: rich text (HTML, with its italics) and plain text.
// The program the user pastes into takes the one it can use. Gives true when it worked, and false when
// the browser refused or has no clipboard to write to. It never throws.
export async function copyReference(html: string, text: string): Promise<boolean> {
    try {
        const item = new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
        });
        await navigator.clipboard.write([item]);
        return true;
    } catch {
        return false;
    }
}
