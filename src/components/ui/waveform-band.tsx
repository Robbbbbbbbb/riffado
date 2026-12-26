import { cn } from "@/lib/utils";

/** Bar heights left to right; odd counts keep each column centred. */
const COLUMNS = [
    1, 3, 7, 7, 7, 7, 5, 1, 1, 1, 1, 3, 3, 3, 3, 3, 5, 5, 5, 5, 5, 5, 5, 5, 5,
    5, 5, 3, 5, 5, 5, 3, 3, 3, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 5, 5,
    5, 5, 5, 5, 5, 7, 5, 5, 3, 3, 1, 1, 1, 1, 1, 1, 1, 3, 5, 7, 7, 7, 7, 5, 5,
    5, 9, 7, 7, 7, 7, 7, 5, 5, 5, 7, 7, 5, 5, 3, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 3, 5, 5, 7, 7, 5, 7, 9, 9, 7, 9, 9, 9, 9, 7, 5, 5, 7, 7, 5, 5, 3, 3,
    1, 1, 1, 1, 1, 3, 5, 5, 5, 5, 5, 7, 7, 5, 5, 7, 7, 7, 5, 5, 5, 5, 5, 5, 3,
    1, 1, 1, 1, 1, 1, 1, 3, 7, 9, 7, 7, 9, 9, 7, 3, 1, 1, 1, 1, 5, 7, 9, 9, 11,
    9, 13, 13, 9, 11,
];

const STEP = 8;
const BAR_WIDTH = 4;
const WIDTH = COLUMNS.length * STEP;
const HEIGHT = 150;

/**
 * The static waveform band along the bottom of the sign-in pages, their
 * only decoration. A tint gradient that fades towards the top; it never
 * animates. Position it with `className` (it is 150px tall and crops its
 * sides on narrow screens).
 */
export function WaveformBand({ className }: { className?: string }) {
    return (
        <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            focusable="false"
            className={cn(
                "pointer-events-none block h-37.5 w-full opacity-35",
                className,
            )}
        >
            <defs>
                <linearGradient
                    id="waveform-band"
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    y1="0"
                    x2={WIDTH}
                    y2="0"
                >
                    <stop offset="0" style={{ stopColor: "var(--tint)" }} />
                    <stop
                        offset="0.5"
                        style={{ stopColor: "var(--voice-4)" }}
                    />
                    <stop offset="1" style={{ stopColor: "var(--voice-2)" }} />
                </linearGradient>
            </defs>
            {COLUMNS.map((count, column) => (
                <rect
                    // biome-ignore lint/suspicious/noArrayIndexKey: bars are positional
                    key={column}
                    x={column * STEP}
                    y={(HEIGHT - count * STEP) / 2}
                    width={BAR_WIDTH}
                    height={count * STEP}
                    rx={BAR_WIDTH / 2}
                    fill="url(#waveform-band)"
                />
            ))}
        </svg>
    );
}
