/**
 * Choose the primary transcript for singular contexts (the `transcript` field,
 * summary input, the v1 transcript endpoint). The user's edited copy wins,
 * then their configured source, then their own 'riffado' transcript, then
 * whatever exists.
 */
export function resolvePrimaryTranscript<T extends { source: string }>(
    transcripts: T[],
    preferredSource: string,
): T | null {
    if (transcripts.length === 0) return null;
    return (
        transcripts.find((t) => t.source === "mixed") ??
        transcripts.find((t) => t.source === preferredSource) ??
        transcripts.find((t) => t.source === "riffado") ??
        transcripts[0]
    );
}
