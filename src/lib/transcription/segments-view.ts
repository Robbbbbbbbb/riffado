import { formatStamp } from "@/lib/format-duration";
import type { TranscriptSegment } from "@/types/transcription";

/** How far from any speech a time may be and still get a snippet. */
const SNIPPET_MAX_GAP_SECONDS = 2;
const SNIPPET_WORDS_BEFORE = 4;
const SNIPPET_WORDS_AFTER = 8;

/** Consecutive segments by one speaker, shown as one block. */
export interface SpeakerTurn {
    speaker: string;
    start: number;
    segments: TranscriptSegment[];
}

/** Group segments the way the transcript text groups them. */
export function groupTurns(segments: TranscriptSegment[]): SpeakerTurn[] {
    const turns: SpeakerTurn[] = [];
    for (const segment of segments) {
        const last = turns.at(-1);
        if (last?.speaker === segment.speaker) {
            last.segments.push(segment);
        } else {
            turns.push({
                speaker: segment.speaker,
                start: segment.start,
                segments: [segment],
            });
        }
    }
    return turns;
}

/** The stored transcript text for these segments. */
export function formatSegments(segments: TranscriptSegment[]): string {
    return groupTurns(segments)
        .map((turn) => {
            const text = turn.segments.map((s) => s.text).join(" ");
            return `[${formatStamp(turn.start)}] ${turn.speaker}\n${text}`;
        })
        .join("\n\n");
}

/** Distinct speaker labels, in order of first appearance. */
export function listSpeakers(segments: TranscriptSegment[]): string[] {
    return [...new Set(segments.map((segment) => segment.speaker))];
}

const VOICES = 6;

/**
 * A speaker's colour, the same on the waveform and in the transcript.
 * `speakers` is every label in order of first appearance.
 */
export function voiceColor(speaker: string, speakers: string[]): string {
    return `var(--voice-${(speakers.indexOf(speaker) % VOICES) + 1})`;
}

/**
 * A few words around `seconds`, or null when nobody speaks near it.
 * Segments without word timings give their whole text.
 */
export function snippetAt(
    segments: TranscriptSegment[],
    seconds: number,
): { speaker: string; text: string } | null {
    let nearest: TranscriptSegment | undefined;
    let nearestGap = Number.POSITIVE_INFINITY;
    for (const segment of segments) {
        const gap = Math.max(segment.start - seconds, seconds - segment.end, 0);
        if (gap < nearestGap) {
            nearest = segment;
            nearestGap = gap;
        }
    }
    if (!nearest || nearestGap > SNIPPET_MAX_GAP_SECONDS) return null;

    const { speaker, words, text } = nearest;
    if (!words?.length) return { speaker, text };

    const found = words.findIndex((word) => word.end >= seconds);
    const at = found === -1 ? words.length - 1 : found;
    const from = Math.max(0, at - SNIPPET_WORDS_BEFORE);
    const to = Math.min(words.length, at + SNIPPET_WORDS_AFTER);
    const snippet = words
        .slice(from, to)
        .map((word) => word.word)
        .join(" ");
    return {
        speaker,
        text: `${from > 0 ? "…" : ""}${snippet}${to < words.length ? "…" : ""}`,
    };
}
