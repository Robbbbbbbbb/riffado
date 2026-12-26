"use client";

import { GlassTabs } from "@/components/liquid-glass/glass-tabs";

/**
 * Single-choice filter row (e.g. All / Untranscribed): a segmented control
 * whose selection slides as a glass lens. Always has a value.
 */
export function FilterGroup<T extends string>({
    value,
    onValueChange,
    options,
    className,
    "aria-label": ariaLabel,
}: {
    value: T;
    onValueChange: (next: T) => void;
    options: readonly { value: T; label: string }[];
    className?: string;
    "aria-label": string;
}) {
    return (
        <GlassTabs
            aria-label={ariaLabel}
            value={value}
            onValueChange={onValueChange}
            options={options}
            size="sm"
            className={className}
        />
    );
}
