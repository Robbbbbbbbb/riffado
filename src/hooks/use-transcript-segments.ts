import { useEffect, useState } from "react";
import type { TranscriptSegment } from "@/types/transcription";

/**
 * Speaker segments for one of a recording's transcripts (the user's own or
 * the edited copy): null when it has none, undefined while unknown. A new `text` (re-transcribe,
 * speaker edit) reloads, keeping the old segments meanwhile; no text means no
 * request.
 */
export function useTranscriptSegments(
    recordingId: string,
    text: string | undefined,
    source: "riffado" | "mixed" = "riffado",
): TranscriptSegment[] | null | undefined {
    const [loaded, setLoaded] = useState<{
        recordingId: string;
        source: string;
        segments: TranscriptSegment[] | null;
    } | null>(null);

    useEffect(() => {
        if (!text) return;
        const controller = new AbortController();
        const load = async () => {
            const response = await fetch(
                `/api/recordings/${recordingId}/transcription/segments?source=${source}`,
                { signal: controller.signal },
            );
            if (!response.ok) return;
            const { segments } = (await response.json()) as {
                segments?: TranscriptSegment[] | null;
            };
            setLoaded({
                recordingId,
                source,
                segments:
                    Array.isArray(segments) && segments.length > 0
                        ? segments
                        : null,
            });
        };
        // Without segments the plain transcript still shows.
        load().catch(() => undefined);
        return () => controller.abort();
    }, [recordingId, source, text]);

    return text &&
        loaded?.recordingId === recordingId &&
        loaded.source === source
        ? loaded.segments
        : undefined;
}
