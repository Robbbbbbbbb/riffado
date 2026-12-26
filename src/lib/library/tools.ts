import { type LibraryRecording, toPassages } from "@/lib/library/library";
import { rankPassages } from "@/lib/library/search";

const MAX_RESULTS = 25;
const TRANSCRIPT_PAGE_CHARS = 40_000;

const dateRange = {
    after: {
        type: "string",
        description: "Only recordings on or after this date, YYYY-MM-DD",
    },
    before: {
        type: "string",
        description: "Only recordings on or before this date, YYYY-MM-DD",
    },
};

/** The read-only tools offered to the Ask model and to MCP clients. */
export const LIBRARY_TOOLS = [
    {
        name: "search_transcripts",
        description:
            "Keyword search across every transcript and summary. Returns the best matching passages with their recording, time and speaker. Try other words if nothing relevant comes back.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Words to look for" },
                limit: { type: "integer", description: "Up to 25, default 10" },
                ...dateRange,
            },
            required: ["query"],
        },
    },
    {
        name: "list_recordings",
        description:
            "List recordings newest first with date, length and the start of each summary. Use it for questions about a period, or about the latest recordings.",
        inputSchema: {
            type: "object",
            properties: {
                offset: { type: "integer" },
                limit: { type: "integer", description: "Up to 25, default 20" },
                ...dateRange,
            },
        },
    },
    {
        name: "get_transcript",
        description:
            "Read one recording's transcript and summary. Long transcripts come in pages: pass next_offset to continue.",
        inputSchema: {
            type: "object",
            properties: {
                recording_id: { type: "string" },
                offset: { type: "integer" },
            },
            required: ["recording_id"],
        },
    },
] as const;

const day = (value: unknown) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)
        ? value.slice(0, 10)
        : null;

const count = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isInteger(value) && value > 0
        ? Math.min(value, MAX_RESULTS)
        : fallback;

const offsetOf = (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) && value > 0
        ? value
        : 0;

/**
 * Run a library tool. `dayOf` turns a recording's time into the calendar
 * date the reader means. Bad input comes back as an `error` the caller can
 * correct.
 */
export function runLibraryTool(
    library: LibraryRecording[],
    name: string,
    args: Record<string, unknown>,
    dayOf: (date: Date) => string,
): object {
    const after = day(args.after);
    const before = day(args.before);
    const inRange = library.filter((recording) => {
        const date = dayOf(recording.date);
        return (!after || date >= after) && (!before || date <= before);
    });
    const about = (recording: LibraryRecording) => ({
        recording_id: recording.id,
        title: recording.title,
        date: dayOf(recording.date),
    });

    if (name === "search_transcripts") {
        if (typeof args.query !== "string" || !args.query.trim()) {
            return { error: "query is required" };
        }
        const byId = new Map(inRange.map((r) => [r.id, r]));
        const found = rankPassages(
            inRange.flatMap(toPassages),
            args.query,
            new Map(inRange.map((r) => [r.id, r.title])),
            count(args.limit, 10),
        );
        return {
            results: found.map((passage) => ({
                ...about(byId.get(passage.recordingId) as LibraryRecording),
                ref: passage.time
                    ? `${passage.recordingId}@${passage.time}`
                    : passage.recordingId,
                speaker: passage.speaker,
                text: passage.text,
            })),
        };
    }

    if (name === "list_recordings") {
        const offset = offsetOf(args.offset);
        const page = inRange.slice(offset, offset + count(args.limit, 20));
        return {
            total: inRange.length,
            recordings: page.map((recording) => ({
                ...about(recording),
                ref: recording.id,
                minutes: Math.round(recording.durationSeconds / 60),
                transcribed: recording.transcript !== "",
                summary: recording.summary.slice(0, 300),
            })),
        };
    }

    if (name === "get_transcript") {
        const recording = library.find((r) => r.id === args.recording_id);
        if (!recording) return { error: "No recording with that id" };
        const offset = offsetOf(args.offset);
        const end = offset + TRANSCRIPT_PAGE_CHARS;
        return {
            ...about(recording),
            ref: recording.id,
            summary: offset === 0 ? recording.summary : undefined,
            transcript: recording.transcript.slice(offset, end),
            next_offset: end < recording.transcript.length ? end : undefined,
        };
    }

    return { error: `Unknown tool: ${name}` };
}
