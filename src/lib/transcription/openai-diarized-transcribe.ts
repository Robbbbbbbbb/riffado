import type { OpenAI } from "openai";
import type { TranscriptionDiarized } from "openai/resources/audio/transcriptions";
import {
    transcodeToMp3,
    transcodeToMp3Segments,
} from "@/lib/transcription/ffmpeg";
import { buildTranscriptionParams } from "@/lib/transcription/format";
import type { TranscriptSegment, TranscriptWord } from "@/types/transcription";

// OpenAI currently rejects diarization chunks over 1,400 seconds. Leave a
// margin for container timestamps and provider-side chunk boundary changes.
const MAX_CHUNK_SECONDS = 20 * 60 - 1;

interface DiarizedTranscriptionOptions {
    client: OpenAI;
    model: string;
    audioBuffer: Buffer;
    durationMs: number;
    filename: string;
    language?: string;
    timeoutMs: number;
}

/**
 * Normalize audio to MP3 and transcribe it with speaker labels. OpenAI's
 * `gpt-*` models cap audio length, so their input is chunked; other
 * (self-hosted) servers get the whole file, which keeps speaker numbering
 * consistent across the recording.
 */
export async function transcribeOpenAIDiarized(
    options: DiarizedTranscriptionOptions,
): Promise<{
    text: string;
    segments: TranscriptSegment[];
    detectedLanguage: null;
}> {
    const {
        client,
        model,
        audioBuffer,
        durationMs,
        filename,
        language,
        timeoutMs,
    } = options;
    const durationSeconds = durationMs / 1000;
    const chunkCount = model.includes("gpt-")
        ? Math.max(1, Math.ceil(durationSeconds / MAX_CHUNK_SECONDS))
        : 1;
    const chunkDuration = durationSeconds / chunkCount;
    const formattedTurns: string[] = [];
    const segments: TranscriptSegment[] = [];

    const transcribeChunk = async (
        mp3: Buffer,
        index: number,
        count: number,
    ) => {
        const file = buildMp3File(mp3, filename, index, count);
        const response = await client.audio.transcriptions.create(
            buildTranscriptionParams({
                file,
                model,
                responseFormat: "diarized_json",
                language,
            }),
            { timeout: timeoutMs },
        );
        const diarized = response as TranscriptionDiarized;
        const formatted = formatDiarizedResponse(
            diarized,
            index,
            count,
            index * chunkDuration,
        );
        formattedTurns.push(...formatted.turns);
        segments.push(...formatted.segments);
    };

    if (chunkCount === 1) {
        await transcribeChunk(await transcodeToMp3(audioBuffer), 0, 1);
    } else {
        for await (const segment of transcodeToMp3Segments(
            audioBuffer,
            chunkDuration,
        )) {
            await transcribeChunk(segment.buffer, segment.index, segment.count);
        }
    }

    return {
        text: formattedTurns.join("\n\n"),
        segments,
        detectedLanguage: null,
    };
}

function buildMp3File(
    buffer: Buffer,
    filename: string,
    index: number,
    chunkCount: number,
): File {
    const stem = filename.replace(/\.[^.]+$/, "");
    const suffix = chunkCount > 1 ? `-part-${index + 1}` : "";
    const view = new Uint8Array(
        buffer.buffer as ArrayBuffer,
        buffer.byteOffset,
        buffer.byteLength,
    );
    return new File([view], `${stem}${suffix}.mp3`, { type: "audio/mpeg" });
}

function formatDiarizedResponse(
    response: TranscriptionDiarized,
    partIndex: number,
    partCount: number,
    timeOffsetSeconds: number,
): { turns: string[]; segments: TranscriptSegment[] } {
    const speakerNumbers = new Map<string, number>();
    const partLabel = partCount > 1 ? ` · Part ${partIndex + 1}` : "";
    const segments: TranscriptSegment[] = [];
    const turns: TranscriptSegment[] = [];

    for (const segment of response.segments ?? []) {
        let speakerNumber = speakerNumbers.get(segment.speaker);
        if (speakerNumber === undefined) {
            speakerNumber = speakerNumbers.size + 1;
            speakerNumbers.set(segment.speaker, speakerNumber);
        }
        const speaker = `Speaker ${speakerNumber}${partLabel}`;
        const start = timeOffsetSeconds + segment.start;
        const end = timeOffsetSeconds + (segment.end ?? segment.start);
        const text = segment.text.trim();
        const words = readWords(segment, timeOffsetSeconds);
        segments.push({
            speaker,
            start,
            end,
            text,
            ...(words.length > 0 ? { words } : {}),
        });

        const previous = turns.at(-1);
        if (previous?.speaker === speaker) {
            previous.text = `${previous.text} ${text}`;
        } else {
            turns.push({ speaker, start, end, text });
        }
    }

    return {
        turns: turns.map(
            (turn) =>
                `[${formatTimestamp(turn.start)}] ${turn.speaker}\n${turn.text}`,
        ),
        segments,
    };
}

/**
 * Word timings are an extension some OpenAI-compatible servers (WhisperX)
 * add to each segment; the SDK types don't declare them.
 */
function readWords(
    segment: object,
    timeOffsetSeconds: number,
): TranscriptWord[] {
    const { words } = segment as { words?: unknown };
    if (!Array.isArray(words)) return [];
    return words.flatMap((entry: unknown) => {
        const { word, start, end } = (entry ?? {}) as Partial<TranscriptWord>;
        if (
            typeof word !== "string" ||
            !Number.isFinite(start) ||
            !Number.isFinite(end)
        ) {
            return [];
        }
        return [
            {
                word,
                start: timeOffsetSeconds + (start as number),
                end: timeOffsetSeconds + (end as number),
            },
        ];
    });
}

function formatTimestamp(seconds: number): string {
    const wholeSeconds = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(wholeSeconds / 3600);
    const minutes = Math.floor((wholeSeconds % 3600) / 60);
    const remainingSeconds = wholeSeconds % 60;
    const minuteText = String(minutes).padStart(2, "0");
    const secondText = String(remainingSeconds).padStart(2, "0");

    return hours > 0
        ? `${String(hours).padStart(2, "0")}:${minuteText}:${secondText}`
        : `${minuteText}:${secondText}`;
}
