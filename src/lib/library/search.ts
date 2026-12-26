/** A searchable stretch of one recording's transcript or summary. */
export interface Passage {
    recordingId: string;
    /** `[mm:ss]` stamp where it starts, without brackets. */
    time: string | null;
    speaker: string | null;
    text: string;
}

const K1 = 1.2;
const B = 0.75;
const STOP_WORDS = new Set(
    "a an and are as at be but by did do does for from had has have he her his how i in is it its me my of on or our she so that the their them there they this to us was we were what when where which who why will with you your about said say".split(
        " ",
    ),
);

/** Lowercased words without punctuation, common words or a plural "s". */
export function tokenize(text: string): string[] {
    return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
        .filter((word) => !STOP_WORDS.has(word))
        .map((word) =>
            word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
                ? word.slice(0, -1)
                : word,
        );
}

/**
 * Rank passages against a query with BM25. `titles` count towards the
 * passages of their recording. Passages with no query word are left out.
 */
export function rankPassages(
    passages: Passage[],
    query: string,
    titles: Map<string, string>,
    limit: number,
): Passage[] {
    const terms = [...new Set(tokenize(query))];
    if (terms.length === 0 || passages.length === 0) return [];

    const documents = passages.map((passage) => {
        const counts = new Map<string, number>();
        const words = tokenize(
            `${titles.get(passage.recordingId) ?? ""} ${passage.speaker ?? ""} ${passage.text}`,
        );
        for (const word of words) {
            counts.set(word, (counts.get(word) ?? 0) + 1);
        }
        return { passage, counts, length: words.length };
    });
    const average =
        documents.reduce((sum, d) => sum + d.length, 0) / documents.length;
    const weights = terms.map((term) => {
        const containing = documents.filter((d) => d.counts.has(term)).length;
        return Math.log(
            1 + (documents.length - containing + 0.5) / (containing + 0.5),
        );
    });

    return documents
        .map(({ passage, counts, length }) => ({
            passage,
            score: terms.reduce((sum, term, i) => {
                const count = counts.get(term) ?? 0;
                return (
                    sum +
                    (weights[i] * count * (K1 + 1)) /
                        (count + K1 * (1 - B + (B * length) / average))
                );
            }, 0),
        }))
        .filter((d) => d.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((d) => d.passage);
}
