import type { TranscriptSegment, TranscriptWord } from "@/types/transcription";

// Past this the changed stretch is re-timed evenly instead of matched.
const MAX_MATCH_CELLS = 4_000_000;

/** A word without case or punctuation, for comparing. */
export const normalizeWord = (word: string) =>
    word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") || word;

/** For each new token, the index of the old word it keeps, or -1. */
function matchWords(before: string[], after: string[]): number[] {
    const matches = new Array<number>(after.length).fill(-1);
    let start = 0;
    while (
        start < before.length &&
        start < after.length &&
        before[start] === after[start]
    ) {
        matches[start] = start;
        start += 1;
    }
    let endBefore = before.length;
    let endAfter = after.length;
    while (
        endBefore > start &&
        endAfter > start &&
        before[endBefore - 1] === after[endAfter - 1]
    ) {
        endBefore -= 1;
        endAfter -= 1;
        matches[endAfter] = endBefore;
    }

    const rows = endBefore - start;
    const cols = endAfter - start;
    if (rows * cols > MAX_MATCH_CELLS) return matches;

    // Longest common subsequence of the changed middle.
    const width = cols + 1;
    const length = new Uint32Array((rows + 1) * width);
    for (let i = rows - 1; i >= 0; i--) {
        for (let j = cols - 1; j >= 0; j--) {
            length[i * width + j] =
                before[start + i] === after[start + j]
                    ? length[(i + 1) * width + j + 1] + 1
                    : Math.max(
                          length[(i + 1) * width + j],
                          length[i * width + j + 1],
                      );
        }
    }
    for (let i = 0, j = 0; i < rows && j < cols; ) {
        if (before[start + i] === after[start + j]) {
            matches[start + j] = start + i;
            i += 1;
            j += 1;
        } else if (length[(i + 1) * width + j] >= length[i * width + j + 1]) {
            i += 1;
        } else {
            j += 1;
        }
    }
    return matches;
}

/**
 * Replace the text of one speaker's block. Words that survive keep their
 * timings; new or changed words share the time between their neighbours.
 * Segments left without words are dropped.
 */
export function retimeBlock(
    segments: TranscriptSegment[],
    text: string,
): TranscriptSegment[] {
    const tokens = text.split(/\s+/).filter(Boolean);
    const blockStart = segments[0].start;
    const blockEnd = segments[segments.length - 1].end;
    const speaker = segments[0].speaker;

    if (!segments.some((segment) => segment.words?.length)) {
        return [
            {
                speaker,
                start: blockStart,
                end: blockEnd,
                text: tokens.join(" "),
            },
        ];
    }

    const old = segments.flatMap((segment, index) =>
        segment.words?.length
            ? segment.words.map((word) => ({ ...word, index }))
            : segment.text
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((word) => ({
                      word,
                      start: segment.start,
                      end: segment.end,
                      index,
                  })),
    );
    const matches = matchWords(
        old.map((w) => normalizeWord(w.word)),
        tokens.map(normalizeWord),
    );

    const words: TranscriptWord[] = [];
    const owners: number[] = [];
    for (let i = 0; i < tokens.length; ) {
        if (matches[i] >= 0) {
            const { start, end, index } = old[matches[i]];
            words.push({ word: tokens[i], start, end });
            owners.push(index);
            i += 1;
            continue;
        }
        let next = i;
        while (next < tokens.length && matches[next] < 0) next += 1;
        const from = words.at(-1)?.end ?? blockStart;
        const to = Math.max(
            from,
            next < tokens.length ? old[matches[next]].start : blockEnd,
        );
        const step = (to - from) / (next - i);
        const owner =
            owners.at(-1) ??
            (next < tokens.length ? old[matches[next]].index : 0);
        for (let k = 0; i < next; i++, k++) {
            words.push({
                word: tokens[i],
                start: from + step * k,
                end: from + step * (k + 1),
            });
            owners.push(owner);
        }
    }

    return segments.flatMap((_, index) => {
        const mine = words.filter((_, i) => owners[i] === index);
        if (mine.length === 0) return [];
        return [
            {
                speaker,
                start: mine[0].start,
                end: mine[mine.length - 1].end,
                text: mine.map((w) => w.word).join(" "),
                words: mine,
            },
        ];
    });
}
