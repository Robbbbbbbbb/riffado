import { useEffect, useState } from "react";
import type { TranscriptSegment } from "@/types/transcription";

/**
 * Speaker segments for the user's own transcript of a recording, or null
 * while loading and when there are none. `text` is that transcript's text:
 * a new one (re-transcribe) reloads, and no transcript means no request.
 */
export function useTranscriptSegments(
    recordingId: string,
    text: string | undefined,
): TranscriptSegment[] | null {
    const [loaded, setLoaded] = useState<{
        recordingId: string;
        text: string;
        segments: TranscriptSegment[];
    } | null>(null);

    useEffect(() => {
        if (!text) return;
        const controller = new AbortController();
        const load = async () => {
            const response = await fetch(
                `/api/recordings/${recordingId}/transcription/segments`,
                { signal: controller.signal },
            );
            if (!response.ok) return;
            const { segments } = (await response.json()) as {
                segments?: TranscriptSegment[] | null;
            };
            if (Array.isArray(segments) && segments.length > 0) {
                setLoaded({ recordingId, text, segments });
            }
        };
        // Without segments the plain transcript still shows.
        load().catch(() => undefined);
        return () => controller.abort();
    }, [recordingId, text]);

    return loaded?.recordingId === recordingId && loaded.text === text
        ? loaded.segments
        : null;
}
