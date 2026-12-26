"use client";

import {
    AudioWaveform,
    Pause,
    Play,
    RotateCcw,
    RotateCw,
    Volume2,
    VolumeX,
} from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
import {
    type KeyboardEvent,
    type PointerEvent,
    type ReactNode,
    useEffect,
    useRef,
    useState,
} from "react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { Slider } from "@/components/ui/slider";
import { BAR_STEP, Waveform } from "@/components/ui/waveform";
import { formatTimeLike } from "@/lib/format-duration";
import {
    listSpeakers,
    snippetAt,
    voiceColor,
} from "@/lib/transcription/segments-view";
import { cn } from "@/lib/utils";
import type { TranscriptSegment } from "@/types/transcription";

/** Seconds the skip buttons and the arrow keys jump. */
export const SKIP_SECONDS = 10;

const NO_PEAKS: number[] = [];

type WaveformStatus = "idle" | "ready" | "decoding" | "skipped" | "error";

interface Props {
    isPlaying: boolean;
    onTogglePlay: () => void;
    currentTime: number;
    duration: number;
    onSeekRatio: (ratio: number) => void;
    onSkip: (deltaSeconds: number) => void;
    playbackSpeed: number;
    onCycleSpeed: () => void;
    volume: number;
    onVolumeChange: (volume: number) => void;
    onToggleMute: () => void;
    scrubberStyle: "waveform" | "slider";
    waveformPeaks: number[] | null;
    waveformStatus: WaveformStatus;
    onDecodeWaveform: () => void;
    /** Timed transcript, shown as a snippet over the scrubber. */
    segments?: TranscriptSegment[] | null;
}

/**
 * The player: the waveform (or a slider when the user picked "slider")
 * between the current and total time, then speed, transport and volume.
 *
 * Pure presentation: state lives in usePlaybackEngine and the parent
 * wires the callbacks. Arrow keys and Space are handled globally by
 * usePlaybackKeyboard, so the scrubber only adds Home/End.
 */
export function RecordingPlayerControls({
    isPlaying,
    onTogglePlay,
    currentTime,
    duration,
    onSeekRatio,
    onSkip,
    playbackSpeed,
    onCycleSpeed,
    volume,
    onVolumeChange,
    onToggleMute,
    scrubberStyle,
    waveformPeaks,
    waveformStatus,
    onDecodeWaveform,
    segments,
}: Props) {
    const seekDisabled = !duration;
    const ratio = duration > 0 ? currentTime / duration : 0;
    const canGenerateWaveform =
        scrubberStyle === "waveform" &&
        (waveformStatus === "skipped" || waveformStatus === "error");

    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
                <span
                    className="min-w-11 shrink-0 text-small font-medium tabular-nums text-strong"
                    aria-live="off"
                >
                    {formatTimeLike(currentTime, duration)}
                </span>

                <SnippetArea segments={segments} duration={duration}>
                    {scrubberStyle === "slider" ? (
                        <Slider
                            value={[ratio * 100]}
                            onValueChange={(value) =>
                                onSeekRatio((value[0] ?? 0) / 100)
                            }
                            max={100}
                            step={0.1}
                            disabled={seekDisabled}
                            aria-label="Seek"
                        />
                    ) : (
                        <WaveformScrubber
                            peaks={waveformPeaks ?? NO_PEAKS}
                            ratio={ratio}
                            currentTime={currentTime}
                            duration={duration}
                            segments={segments}
                            disabled={seekDisabled}
                            busy={waveformStatus === "decoding"}
                            onSeekRatio={onSeekRatio}
                        />
                    )}
                </SnippetArea>

                <span className="min-w-11 shrink-0 text-right text-small tabular-nums text-muted-foreground">
                    {formatTimeLike(duration, duration)}
                </span>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={onCycleSpeed}
                        aria-label={`Playback speed ${formatSpeed(playbackSpeed)}. Click to change.`}
                        className="motion-press flex h-8 min-w-11 items-center justify-center rounded-full bg-foreground/6 px-2.5 text-xs font-semibold tabular-nums text-strong outline-none hover:bg-foreground/10 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                        {formatSpeed(playbackSpeed)}
                    </button>
                    {canGenerateWaveform ? (
                        <PlayerIconButton
                            label={
                                waveformStatus === "error"
                                    ? "Retry waveform"
                                    : "Generate waveform"
                            }
                            onClick={onDecodeWaveform}
                        >
                            <AudioWaveform
                                className="size-4"
                                strokeWidth={1.8}
                            />
                        </PlayerIconButton>
                    ) : null}
                </div>

                <div className="flex items-center gap-3">
                    <PlayerIconButton
                        label={`Back ${SKIP_SECONDS} seconds`}
                        onClick={() => onSkip(-SKIP_SECONDS)}
                        disabled={seekDisabled}
                    >
                        <RotateCcw className="size-5" strokeWidth={1.8} />
                    </PlayerIconButton>
                    <GlassButton
                        material="tinted"
                        size="lg"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? "Pause" : "Play"}
                        className="w-12 !px-0 bg-primary text-primary-foreground"
                    >
                        {isPlaying ? (
                            <Pause
                                className="size-4.5 fill-current"
                                strokeWidth={0}
                            />
                        ) : (
                            <Play
                                className="ml-0.5 size-4.5 fill-current"
                                strokeWidth={0}
                            />
                        )}
                    </GlassButton>
                    <PlayerIconButton
                        label={`Forward ${SKIP_SECONDS} seconds`}
                        onClick={() => onSkip(SKIP_SECONDS)}
                        disabled={seekDisabled}
                    >
                        <RotateCw className="size-5" strokeWidth={1.8} />
                    </PlayerIconButton>
                </div>

                <div className="flex justify-end">
                    <VolumeControl
                        volume={volume}
                        onVolumeChange={onVolumeChange}
                        onToggleMute={onToggleMute}
                    />
                </div>
            </div>
        </div>
    );
}

/**
 * Wraps the scrubber and shows what is said under the pointer, while
 * hovering and while dragging.
 */
function SnippetArea({
    segments,
    duration,
    children,
}: {
    segments?: TranscriptSegment[] | null;
    duration: number;
    children: ReactNode;
}) {
    const [ratio, setRatio] = useState<number | null>(null);
    const snippet =
        ratio !== null && segments && duration > 0
            ? snippetAt(segments, ratio * duration)
            : null;

    const track = (e: PointerEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        setRatio(
            Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        );
    };
    const clear = () => setRatio(null);

    return (
        <div
            className="relative min-w-0 flex-1"
            onPointerDown={track}
            onPointerMove={track}
            onPointerLeave={clear}
            onPointerCancel={clear}
        >
            {children}
            {ratio !== null && duration > 0 ? (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-px bg-foreground/40"
                    style={{ left: `${ratio * 100}%` }}
                />
            ) : null}
            {snippet && ratio !== null ? (
                <div
                    data-testid="scrubber-snippet"
                    aria-hidden="true"
                    className="squircle pointer-events-none absolute bottom-full z-50 mb-3 w-64 rounded-[var(--radius-control)] bg-popover/85 p-3 text-popover-foreground shadow-menu backdrop-blur-2xl backdrop-saturate-150"
                    // Sliding the box by the same ratio keeps it inside the bar.
                    style={{
                        left: `${ratio * 100}%`,
                        transform: `translateX(-${ratio * 100}%)`,
                    }}
                >
                    <p
                        className="text-xs font-semibold tabular-nums text-strong"
                        style={
                            segments && listSpeakers(segments).length > 1
                                ? {
                                      color: voiceColor(
                                          snippet.speaker,
                                          listSpeakers(segments),
                                      ),
                                  }
                                : undefined
                        }
                    >
                        {snippet.speaker} ·{" "}
                        {formatTimeLike(ratio * duration, duration)}
                    </p>
                    <p className="line-clamp-3 text-small">{snippet.text}</p>
                </div>
            ) : null}
        </div>
    );
}

function formatSpeed(speed: number): string {
    return `${speed}×`;
}

function PlayerIconButton({
    label,
    onClick,
    disabled,
    className,
    children,
}: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-label={label}
            title={label}
            className={cn(
                "motion-press flex size-9 shrink-0 items-center justify-center rounded-full text-subtle outline-none hover:bg-foreground/8 hover:text-strong focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-40",
                className,
            )}
        >
            {children}
        </button>
    );
}

/**
 * Seekable waveform. Reports itself as a slider; click or drag to seek.
 * The bar count follows the measured width.
 */
function WaveformScrubber({
    peaks,
    ratio,
    currentTime,
    duration,
    segments,
    disabled,
    busy,
    onSeekRatio,
}: {
    peaks: number[];
    ratio: number;
    currentTime: number;
    duration: number;
    segments?: TranscriptSegment[] | null;
    disabled: boolean;
    busy: boolean;
    onSeekRatio: (ratio: number) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const [columns, setColumns] = useState(120);

    useEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(([entry]) => {
            const width = entry?.contentRect.width ?? 0;
            if (width > 0) {
                setColumns(Math.max(24, Math.floor(width / BAR_STEP)));
            }
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const seekFromPointer = (e: PointerEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        onSeekRatio(
            Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        );
    };

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Home") {
            e.preventDefault();
            onSeekRatio(0);
        } else if (e.key === "End") {
            e.preventDefault();
            onSeekRatio(1);
        }
    };

    return (
        <div
            ref={ref}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            aria-valuetext={`${formatTimeLike(currentTime, duration)} of ${formatTimeLike(duration, duration)}`}
            aria-disabled={disabled || undefined}
            aria-busy={busy || undefined}
            data-testid="player-scrubber"
            onPointerDown={(e) => {
                if (disabled) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                seekFromPointer(e);
            }}
            onPointerMove={(e) => {
                if (
                    disabled ||
                    !e.currentTarget.hasPointerCapture(e.pointerId)
                ) {
                    return;
                }
                seekFromPointer(e);
            }}
            onKeyDown={onKeyDown}
            className={cn(
                "rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                disabled ? "cursor-default" : "cursor-pointer",
            )}
        >
            <Waveform
                peaks={peaks}
                progress={ratio}
                columns={columns}
                spans={segments}
                duration={duration}
                className={cn("h-10 lg:h-14", busy && "motion-breathe")}
            />
        </div>
    );
}

function VolumeControl({
    volume,
    onVolumeChange,
    onToggleMute,
}: {
    volume: number;
    onVolumeChange: (volume: number) => void;
    onToggleMute: () => void;
}) {
    const muted = volume === 0;
    const Icon = muted ? VolumeX : Volume2;
    return (
        <PopoverPrimitive.Root>
            <PopoverPrimitive.Trigger asChild>
                <button
                    type="button"
                    aria-label="Volume"
                    title="Volume"
                    className="motion-press flex size-9 shrink-0 items-center justify-center rounded-full text-subtle outline-none hover:bg-foreground/8 hover:text-strong focus-visible:ring-[3px] focus-visible:ring-ring/50 max-lg:hidden"
                >
                    <Icon className="size-4" strokeWidth={1.8} />
                </button>
            </PopoverPrimitive.Trigger>
            <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                    side="top"
                    align="end"
                    sideOffset={14}
                    collisionPadding={12}
                    className="motion-popover squircle z-50 flex w-48 origin-(--radix-popover-content-transform-origin) items-center gap-3 rounded-[var(--radius-control)] border border-border bg-popover p-3 text-popover-foreground shadow-md"
                >
                    <button
                        type="button"
                        onClick={onToggleMute}
                        aria-label={muted ? "Unmute" : "Mute"}
                        className="motion-press flex size-7 shrink-0 items-center justify-center rounded-md text-subtle outline-none hover:text-strong focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                        <Icon className="size-4" />
                    </button>
                    <Slider
                        value={[volume]}
                        onValueChange={(value) =>
                            onVolumeChange(value[0] ?? 75)
                        }
                        max={100}
                        aria-label="Volume"
                    />
                </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
    );
}
