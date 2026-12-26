/** A recording, and possibly a moment in it, that an answer cites. */
export interface AskSource {
    recordingId: string;
    title: string;
    date: string;
    seconds: number | null;
}

export interface AskMessage {
    role: "user" | "assistant";
    content: string;
}

export interface AskReply {
    answer: string;
    sources: AskSource[];
}
