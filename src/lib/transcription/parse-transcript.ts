const TIMESTAMP_RE = /^\[(\d{1,2}(?::\d{2}){1,2})\]\s*(.*)$/;
const SPEAKER_HEADER_RE = /^(Speaker\s+\w+(?:\s+·\s+Part\s+\d+)?)$/;
const SPEAKER_RE = /^(SPEAKER_\w+|Speaker\s+\w+|UNKNOWN):\s*(.*)$/;

/** One block of transcript: optional timestamp, optional speaker label, text. */
export interface TranscriptBlock {
    time: string | null;
    speaker: string | null;
    text: string;
}

/**
 * Split a stored transcript into readable blocks. Understands the
 * formats Riffado writes: `[mm:ss] text` lines, `[mm:ss] Speaker 1`
 * headers followed by their text, `SPEAKER_00: text` turns, and plain
 * text (one block per line).
 */
export function parseTranscript(text: string): TranscriptBlock[] {
    const blocks: TranscriptBlock[] = [];
    let continuing = false;
    for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
        const line = raw.trim();
        if (!line) {
            continuing = false;
            continue;
        }
        const stamped = line.match(TIMESTAMP_RE);
        const body = stamped ? stamped[2] : line;
        const header = stamped ? body.match(SPEAKER_HEADER_RE) : null;
        const labeled = body.match(SPEAKER_RE);

        if (header) {
            blocks.push({
                time: stamped?.[1] ?? null,
                speaker: header[1],
                text: "",
            });
            continuing = true;
        } else if (labeled) {
            blocks.push({
                time: stamped?.[1] ?? null,
                speaker: labeled[1],
                text: labeled[2],
            });
            continuing = true;
        } else if (stamped) {
            blocks.push({ time: stamped[1], speaker: null, text: body });
            continuing = true;
        } else if (continuing && blocks.length > 0) {
            const last = blocks[blocks.length - 1];
            last.text = last.text ? `${last.text} ${line}` : line;
        } else {
            blocks.push({ time: null, speaker: null, text: line });
            continuing = false;
        }
    }
    return blocks;
}
