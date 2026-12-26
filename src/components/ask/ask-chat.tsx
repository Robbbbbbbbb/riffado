"use client";

import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { getApiErrorMessage } from "@/lib/api-errors";
import type { AskMessage, AskReply, AskSource } from "@/types/ask";

interface AskChatProps {
    /** Limits the questions to one recording; null asks all of them. */
    recordingId: string | null;
    /** Shows a cited moment in place; return false to follow the link. */
    onOpenSource?: (source: AskSource) => boolean;
}

type ChatMessage = AskMessage & { sources?: AskSource[] };

const LIBRARY_SUGGESTIONS = [
    "What came out of my latest meetings?",
    "List the open action items from the past two weeks",
    "What decisions have been made recently?",
];
const RECORDING_SUGGESTIONS = [
    "Summarize the main points",
    "Who agreed to do what?",
    "Draft a follow-up email",
];

const clock = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
};

function sourceHref(source: AskSource) {
    const at = source.seconds === null ? "" : `?t=${source.seconds}`;
    return `/recordings/${source.recordingId}${at}`;
}

/** An answer with its `[n]` citations turned into links. */
function Answer({
    message,
    onOpenSource,
}: {
    message: ChatMessage;
    onOpenSource: AskChatProps["onOpenSource"];
}) {
    const open = (event: MouseEvent, source: AskSource) => {
        // Let modified clicks open a new tab as usual.
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        if (onOpenSource?.(source)) event.preventDefault();
    };
    const sources = message.sources ?? [];
    return (
        <div className="flex flex-col gap-3">
            <p className="whitespace-pre-wrap text-ui leading-6 text-foreground">
                {message.content.split(/(\[\d+\])/).map((part, i) => {
                    const number = Number(part.match(/^\[(\d+)\]$/)?.[1]);
                    const source = sources[number - 1];
                    return source ? (
                        <Link
                            // biome-ignore lint/suspicious/noArrayIndexKey: the text never reorders
                            key={i}
                            href={sourceHref(source)}
                            onClick={(event) => open(event, source)}
                            title={source.title}
                            className="text-small font-semibold text-primary hover:underline"
                        >
                            {part}
                        </Link>
                    ) : (
                        part
                    );
                })}
            </p>
            {sources.length > 0 ? (
                <ol
                    aria-label="Sources"
                    className="flex flex-col gap-1 border-t border-hairline pt-2.5 text-small text-subtle"
                >
                    {sources.map((source, i) => (
                        <li key={sourceHref(source)}>
                            <Link
                                href={sourceHref(source)}
                                onClick={(event) => open(event, source)}
                                className="hover:text-foreground hover:underline"
                            >
                                [{i + 1}] {source.title},{" "}
                                {new Date(source.date).toLocaleDateString()}
                                {source.seconds === null
                                    ? ""
                                    : ` at ${clock(source.seconds)}`}
                            </Link>
                        </li>
                    ))}
                </ol>
            ) : null}
        </div>
    );
}

/**
 * Chat about the user's recordings. The conversation is kept for the
 * browser tab, so following a source and coming back doesn't lose it.
 */
export function AskChat({ recordingId, onOpenSource }: AskChatProps) {
    const storageKey = `ask:${recordingId ?? "all"}`;
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [draft, setDraft] = useState("");
    const [isAsking, setIsAsking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const bottomRef = useRef<HTMLDivElement>(null);
    // Bumped by "New chat" so a late answer to the old one is dropped.
    const chatRef = useRef(0);

    useEffect(() => {
        try {
            const saved = sessionStorage.getItem(storageKey);
            if (saved) setMessages(JSON.parse(saved));
        } catch {
            // Storage is a convenience; an unreadable entry starts fresh.
        }
    }, [storageKey]);

    const save = (next: ChatMessage[]) => {
        setMessages(next);
        try {
            sessionStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
            // Full or blocked storage only loses the history.
        }
    };

    useEffect(() => {
        if (messages.length > 0 || isAsking) {
            bottomRef.current?.scrollIntoView({ block: "end" });
        }
    }, [messages, isAsking]);

    const send = async (question: string) => {
        const content = question.trim();
        if (!content || isAsking) return;
        const chat = chatRef.current;
        const next: ChatMessage[] = [...messages, { role: "user", content }];
        save(next);
        setDraft("");
        setError(null);
        setIsAsking(true);

        const fail = (message: string) => {
            // Keep the question in the box so it can be sent again.
            save(messages);
            setDraft(content);
            setError(message);
        };
        try {
            const response = await fetch("/api/ask", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    messages: next
                        .slice(-21)
                        .map(({ role, content }) => ({ role, content })),
                    recordingId: recordingId ?? undefined,
                    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                }),
            });
            if (chat !== chatRef.current) return;
            if (!response.ok) {
                fail(await getApiErrorMessage(response, "Couldn't answer"));
                return;
            }
            const reply = (await response.json()) as AskReply;
            save([
                ...next,
                {
                    role: "assistant",
                    content: reply.answer,
                    sources: reply.sources,
                },
            ]);
        } catch {
            if (chat === chatRef.current) fail("Couldn't reach the server");
        } finally {
            if (chat === chatRef.current) setIsAsking(false);
        }
    };

    const reset = () => {
        chatRef.current += 1;
        save([]);
        setDraft("");
        setError(null);
        setIsAsking(false);
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {/* Sits on the composer until the chat fills the panel. */}
                <div className="flex min-h-full flex-col justify-end gap-4 px-3 py-3">
                    {messages.length === 0 ? (
                        <div className="flex flex-col items-start gap-2">
                            <p className="pb-1 text-small text-muted-foreground">
                                Answers come from your transcripts and link to
                                where they were said. Your text AI provider
                                receives the question and the passages it needs.
                            </p>
                            {(recordingId
                                ? RECORDING_SUGGESTIONS
                                : LIBRARY_SUGGESTIONS
                            ).map((suggestion) => (
                                <Button
                                    key={suggestion}
                                    variant="outline"
                                    size="compact"
                                    className="h-auto max-w-full whitespace-normal py-1.5 text-left"
                                    onClick={() => send(suggestion)}
                                >
                                    {suggestion}
                                </Button>
                            ))}
                        </div>
                    ) : (
                        <Button
                            variant="link"
                            size="compact"
                            className="self-center text-muted-foreground"
                            onClick={reset}
                        >
                            New chat
                        </Button>
                    )}
                    {messages.map((message, i) =>
                        message.role === "user" ? (
                            <p
                                // biome-ignore lint/suspicious/noArrayIndexKey: messages are only appended
                                key={i}
                                className="squircle self-end whitespace-pre-wrap rounded-[var(--radius-control)] bg-accent px-3 py-2 text-ui text-strong"
                            >
                                {message.content}
                            </p>
                        ) : (
                            <Answer
                                // biome-ignore lint/suspicious/noArrayIndexKey: messages are only appended
                                key={i}
                                message={message}
                                onOpenSource={onOpenSource}
                            />
                        ),
                    )}
                    {isAsking ? (
                        <output className="text-small text-subtle">
                            Looking through your transcripts...
                        </output>
                    ) : null}
                    {error ? (
                        <p role="alert" className="text-small text-destructive">
                            {error}
                        </p>
                    ) : null}
                    <div ref={bottomRef} />
                </div>
            </div>

            <form
                className="flex shrink-0 items-end gap-2 p-3 pt-0"
                onSubmit={(event) => {
                    event.preventDefault();
                    send(draft);
                }}
            >
                <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                        if (
                            event.key === "Enter" &&
                            !event.shiftKey &&
                            !event.nativeEvent.isComposing
                        ) {
                            event.preventDefault();
                            send(draft);
                        }
                    }}
                    rows={2}
                    maxLength={20_000}
                    aria-label="Your question"
                    placeholder={
                        recordingId
                            ? "Ask about this recording"
                            : "Ask about any recording"
                    }
                    className="squircle field-sizing-content max-h-40 min-w-0 flex-1 resize-none rounded-[var(--radius-control)] border border-border bg-card px-3 py-2 text-ui text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
                <Button
                    type="submit"
                    size="icon-compact"
                    disabled={isAsking || !draft.trim()}
                    aria-label="Send"
                >
                    <ArrowUp />
                </Button>
            </form>
        </div>
    );
}
