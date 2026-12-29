export function chunkText(
    text: string,
    chunkSize: number = 800,
    overlap: number = 150
): string[] {
    const cleanedText = text.replace(/\s+/g, " ").trim();
    if (!cleanedText) return [];

    const chunks: string[] = [];
    let start = 0;

    while (start < cleanedText.length) {
        const chunk = cleanedText.slice(start, start + chunkSize).trim();
        if (chunk.length > 0) {
            chunks.push(chunk);
        }

        if (start + chunkSize >= cleanedText.length) {
            break;
        }

        start += chunkSize - overlap;
    }

    return chunks;
}
