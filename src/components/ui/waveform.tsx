"use client";

import { memo, useId } from "react";
import { voiceColor } from "@/lib/transcription/segments-view";
import { cn } from "@/lib/utils";

/** Horizontal space one bar takes, bar plus gap, in viewBox units. */
export const BAR_STEP = 5;
const BAR_WIDTH = 3;
const HEIGHT = 56;

/** A run of time spoken by one voice. */
export interface VoiceSpan {
    start: number;
    end: number;
    speaker: string;
}

interface WaveformProps {
    /** Normalized peaks in [0, 1]. */
    peaks: number[];
    /** Playback position in [0, 1]. */
    progress: number;
    /** Number of bars to draw. */
    columns?: number;
    /** Colours each bar by speaker when two or more are present. */
    spans?: VoiceSpan[] | null;
    /** Length in seconds; needed to place `spans`. */
    duration?: number;
    className?: string;
}

function sample(peaks: number[], columns: number): number[] {
    if (peaks.length === 0) return new Array<number>(columns).fill(0);
    const ratio = peaks.length / columns;
    return Array.from({ length: columns }, (_, i) => {
        const start = Math.floor(i * ratio);
        const end = Math.max(start + 1, Math.floor((i + 1) * ratio));
        let peak = 0;
        for (let j = start; j < end && j < peaks.length; j++) {
            if (peaks[j] > peak) peak = peaks[j];
        }
        return peak;
    });
}

/** One fill per bar, or null where the track's own gradient applies. */
function voiceFills(
    spans: VoiceSpan[] | null | undefined,
    duration: number,
    columns: number,
): (string | null)[] | null {
    if (!spans?.length || duration <= 0) return null;
    const speakers = [...new Set(spans.map((span) => span.speaker))];
    if (speakers.length < 2) return null;
    let index = 0;
    return Array.from({ length: columns }, (_, i) => {
        const time = ((i + 0.5) / columns) * duration;
        while (index < spans.length - 1 && spans[index].end < time) index++;
        const span = spans[index];
        if (time < span.start || time > span.end) return null;
        return voiceColor(span.speaker, speakers);
    });
}

const Bars = memo(function Bars({
    values,
    fills,
    fill,
}: {
    values: number[];
    fills: (string | null)[] | null;
    fill: string;
}) {
    return values.map((value, i) => {
        const height = Math.max(BAR_WIDTH, value * HEIGHT);
        return (
            <rect
                // biome-ignore lint/suspicious/noArrayIndexKey: bars are positional
                key={i}
                x={i * BAR_STEP}
                y={(HEIGHT - height) / 2}
                width={BAR_WIDTH}
                height={height}
                rx={BAR_WIDTH / 2}
                style={{ fill: fills?.[i] ?? fill }}
            />
        );
    });
});

/**
 * Rounded-bar waveform. The played part is drawn in the tint gradient (or
 * each speaker's colour) and revealed by a clip that moves with playback,
 * so a time update changes two attributes rather than every bar.
 */
export function Waveform({
    peaks,
    progress,
    columns = 120,
    spans,
    duration = 0,
    className,
}: WaveformProps) {
    const id = useId();
    const values = sample(peaks, columns);
    const fills = voiceFills(spans, duration, columns);
    const width = columns * BAR_STEP - (BAR_STEP - BAR_WIDTH);
    const head = Math.max(0, Math.min(1, progress)) * width;

    return (
        <svg
            viewBox={`0 0 ${width} ${HEIGHT}`}
            preserveAspectRatio="none"
            className={cn("block h-14 w-full overflow-visible", className)}
            aria-hidden="true"
        >
            <defs>
                <linearGradient
                    id={`${id}-tint`}
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    y1="0"
                    x2={width}
                    y2="0"
                >
                    <stop offset="0" style={{ stopColor: "var(--tint)" }} />
                    <stop
                        offset="1"
                        style={{ stopColor: "var(--tint-bright)" }}
                    />
                </linearGradient>
                <clipPath id={`${id}-played`}>
                    <rect x="0" y="0" width={head} height={HEIGHT} />
                </clipPath>
            </defs>
            <g opacity={fills ? 0.45 : 1}>
                <Bars values={values} fills={fills} fill="var(--wave-rest)" />
            </g>
            <g clipPath={`url(#${id}-played)`}>
                <Bars values={values} fills={fills} fill={`url(#${id}-tint)`} />
            </g>
            <rect
                x={Math.max(0, head - 1)}
                y="-3"
                width="2"
                height={HEIGHT + 6}
                rx="1"
                style={{
                    fill: "var(--strong)",
                    filter: "drop-shadow(0 0 3px var(--tint-bright))",
                }}
            />
        </svg>
    );
}
