"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import type * as React from "react";

import { cn } from "@/lib/utils";

function Switch({
    className,
    ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
    return (
        <SwitchPrimitive.Root
            data-slot="switch"
            className={cn(
                "peer data-[state=checked]:bg-primary data-[state=unchecked]:bg-input focus-visible:border-ring focus-visible:ring-ring/50  inline-flex h-6 w-10 shrink-0 items-center rounded-full border border-transparent shadow-xs transition-colors duration-150 ease-(--ease-in-out) outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50",
                className,
            )}
            {...props}
        >
            <SwitchPrimitive.Thumb
                data-slot="switch-thumb"
                className={cn(
                    "pointer-events-none block size-5 rounded-full bg-white shadow-sm ring-0 transition-transform duration-150 ease-(--ease-in-out) data-[state=checked]:translate-x-[1.125rem] data-[state=unchecked]:translate-x-px",
                )}
            />
        </SwitchPrimitive.Root>
    );
}

export { Switch };
