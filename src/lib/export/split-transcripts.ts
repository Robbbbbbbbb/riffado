/**
 * A recording's original transcript (the user's own, else the imported
 * one) and its edited copy, so exports carry both.
 */
export function splitTranscripts<
    T extends { recordingId: string; source: string },
>(rows: T[]): { originals: Map<string, T>; edits: Map<string, T> } {
    const originals = new Map<string, T>();
    const edits = new Map<string, T>();
    for (const row of rows) {
        if (row.source === "mixed") {
            edits.set(row.recordingId, row);
        } else if (
            row.source === "riffado" ||
            !originals.has(row.recordingId)
        ) {
            originals.set(row.recordingId, row);
        }
    }
    return { originals, edits };
}
