"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { voiceColor } from "@/lib/transcription/segments-view";

interface PanelProps {
    speakers: string[];
    onRename: (speaker: string, name: string) => void;
    /** Transcribes again with this many speakers. */
    onRetranscribe: (numSpeakers: number) => void;
}

/** How many speakers were found, their names, and a way to correct both. */
export function SpeakerPanel({
    speakers,
    onRename,
    onRetranscribe,
}: PanelProps) {
    const [renaming, setRenaming] = useState<string | null>(null);
    const [name, setName] = useState("");
    const [count, setCount] = useState<string | null>(null);
    const numSpeakers = Number(count);
    const validCount =
        Number.isInteger(numSpeakers) && numSpeakers >= 1 && numSpeakers <= 32;

    return (
        <section aria-label="Speakers" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className="mr-1 flex flex-col items-start">
                    <span className="text-small text-muted-foreground">
                        {speakers.length}{" "}
                        {speakers.length === 1 ? "speaker" : "speakers"}
                    </span>
                    {count === null ? (
                        <Button
                            variant="link"
                            size="compact"
                            className="h-auto px-0 text-muted-foreground underline hover:text-strong"
                            onClick={() => setCount(String(speakers.length))}
                        >
                            Wrong number?
                        </Button>
                    ) : null}
                </div>
                {speakers.map((speaker) =>
                    speaker === renaming ? (
                        <form
                            key={speaker}
                            className="flex gap-2"
                            onSubmit={(event) => {
                                event.preventDefault();
                                const next = name.trim();
                                if (next && next !== speaker) {
                                    onRename(speaker, next);
                                }
                                setRenaming(null);
                            }}
                        >
                            <Input
                                autoFocus
                                aria-label={`New name for ${speaker}`}
                                value={name}
                                maxLength={60}
                                className="h-8 w-44"
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => setName(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Escape") setRenaming(null);
                                }}
                            />
                            <Button type="submit" variant="ink" size="compact">
                                Save
                            </Button>
                        </form>
                    ) : (
                        <Button
                            key={speaker}
                            variant="quiet"
                            size="compact"
                            aria-label={`Rename ${speaker}`}
                            onClick={() => {
                                setRenaming(speaker);
                                setName(speaker);
                            }}
                        >
                            <span
                                style={
                                    speakers.length > 1
                                        ? {
                                              color: voiceColor(
                                                  speaker,
                                                  speakers,
                                              ),
                                          }
                                        : undefined
                                }
                            >
                                {speaker}
                            </span>
                        </Button>
                    ),
                )}
            </div>
            {count !== null ? (
                <form
                    className="flex flex-wrap items-center gap-2"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (!validCount) return;
                        setCount(null);
                        onRetranscribe(numSpeakers);
                    }}
                >
                    <Input
                        autoFocus
                        type="number"
                        min={1}
                        max={32}
                        aria-label="Number of speakers"
                        value={count}
                        className="h-8 w-20"
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setCount(e.target.value)}
                    />
                    <Button
                        type="submit"
                        variant="ink"
                        size="compact"
                        disabled={!validCount}
                    >
                        Transcribe again
                    </Button>
                    <Button
                        type="button"
                        variant="quiet"
                        size="compact"
                        onClick={() => setCount(null)}
                    >
                        Cancel
                    </Button>
                    <p className="w-full text-small text-muted-foreground">
                        Sent to your transcription server. OpenAI models ignore
                        it.
                    </p>
                </form>
            ) : null}
        </section>
    );
}

/** A block's speaker name; picking another moves the block to them. */
export function SpeakerMenu({
    speaker,
    speakers,
    onReassign,
}: {
    speaker: string;
    speakers: string[];
    onReassign: (name: string) => void;
}) {
    let next = 1;
    while (speakers.includes(`Speaker ${next}`)) next += 1;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label={`Change speaker, now ${speaker}`}
                style={
                    speakers.length > 1
                        ? { color: voiceColor(speaker, speakers) }
                        : undefined
                }
                className="squircle -ml-1.5 self-start rounded-[var(--radius-small)] px-1.5 pt-1.5 pb-0.5 text-small font-semibold text-strong outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
                {speaker}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
                <DropdownMenuLabel>This part was said by</DropdownMenuLabel>
                {speakers
                    .filter((other) => other !== speaker)
                    .map((other) => (
                        <DropdownMenuItem
                            key={other}
                            onSelect={() => onReassign(other)}
                        >
                            {other}
                        </DropdownMenuItem>
                    ))}
                <DropdownMenuItem
                    onSelect={() => onReassign(`Speaker ${next}`)}
                >
                    New speaker
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
