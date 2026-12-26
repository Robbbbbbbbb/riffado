import type { LibraryRecording } from "@/lib/library/library";
import type { AskSource } from "@/types/ask";

const CITATION = /\s?\[\[([^\][@]+)(?:@(\d{1,3}(?::\d{2}){1,2}))?\]\]/g;

const toSeconds = (time: string) =>
    time.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);

/**
 * Replace the model's `[[ref]]` citations with `[n]` and list what each
 * number points to. Refs to recordings that don't exist are dropped.
 */
export function numberCitations(
    answer: string,
    library: LibraryRecording[],
): { answer: string; sources: AskSource[] } {
    const sources: AskSource[] = [];
    const text = answer.replace(CITATION, (_, id: string, time?: string) => {
        const recording = library.find((r) => r.id === id.trim());
        if (!recording) return "";
        const stamp = time ? toSeconds(time) : null;
        // A made-up time past the end falls back to the whole recording.
        const seconds =
            stamp !== null && stamp <= recording.durationSeconds ? stamp : null;
        let index = sources.findIndex(
            (s) => s.recordingId === recording.id && s.seconds === seconds,
        );
        if (index < 0) {
            index =
                sources.push({
                    recordingId: recording.id,
                    title: recording.title,
                    date: recording.date.toISOString(),
                    seconds,
                }) - 1;
        }
        return ` [${index + 1}]`;
    });
    return { answer: text.trim(), sources };
}
