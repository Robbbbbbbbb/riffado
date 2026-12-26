"use client";

import {
    MessageCircle,
    PanelLeftClose,
    PanelLeftOpen,
    Search,
    Settings,
    TextAlignStart,
    X,
} from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { useId } from "react";
import { UserMenu } from "@/components/dashboard/user-menu";
import { LogoWordmark } from "@/components/icons/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { useSidebarCollapsed } from "@/hooks/use-sidebar-collapsed";
import { cn } from "@/lib/utils";
import type { RecorderDevice } from "@/types/device";

interface LibrarySidebarProps {
    /** Total recordings in the library. The count is hidden at zero. */
    recordingCount: number;
    devices: RecorderDevice[];
    /** True while Plaud has signed the user out (connection invalidated). */
    plaudNeedsReconnect: boolean;
    query: string;
    onQueryChange: (next: string) => void;
    onEnterSelectFirst: () => void;
    searchRef: React.RefObject<HTMLInputElement | null>;
    /** Clears search and filters so the full library shows. */
    onShowLibrary: () => void;
    isAdmin: boolean;
    userEmail: string | null;
    userName: string | null;
    isHosted: boolean;
    onOpenSettings: () => void;
    /** Called on hover or focus of a Settings entry so its data can load before the click. */
    onSettingsIntent: () => void;
    onOpenShortcuts: () => void;
    /** Opens Ask here; without it the entry links to the Library. */
    onAsk?: () => void;
    className?: string;
}

/** `sidebar` is the desktop sidebar; `drawer` the phone menu, with 44px rows. */
export type LibraryNavVariant = "sidebar" | "drawer";

const navStyles = {
    sidebar: {
        item: "h-9 gap-2.5 px-2.5",
        label: "text-ui",
        count: "text-xs",
        heading: "px-2.5 text-xs",
        row: "gap-2.5 px-2.5 py-1.5",
        name: "text-ui",
        status: "text-xs",
    },
    drawer: {
        item: "h-11 gap-3 px-3",
        label: "text-row leading-5",
        count: "text-small leading-4",
        heading: "px-3 text-small leading-4",
        row: "min-h-13 gap-2 py-1.5 pr-3 pl-2",
        name: "text-row leading-5",
        status: "text-small leading-4",
    },
} as const;

/** The Library entry with its recording count, hidden at zero. */
export function LibraryNavItem({
    recordingCount,
    onClick,
    variant,
}: {
    recordingCount: number;
    onClick: () => void;
    variant: LibraryNavVariant;
}) {
    const s = navStyles[variant];
    return (
        <button
            type="button"
            onClick={onClick}
            aria-current="page"
            className={cn(
                "squircle flex items-center rounded-[var(--radius-control)] bg-primary/12 text-left outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                s.item,
            )}
        >
            <TextAlignStart
                className="size-4.5 shrink-0 text-tint"
                aria-hidden="true"
            />
            <span className={cn("flex-1 font-semibold text-strong", s.label)}>
                Library
            </span>
            {recordingCount > 0 ? (
                <span
                    className={cn(
                        "text-muted-foreground tabular-nums",
                        s.count,
                    )}
                >
                    {recordingCount}
                </span>
            ) : null}
        </button>
    );
}

const ASK_HREF = "/dashboard?ask=1";

/** The way into the chat over all recordings. */
export function AskNavItem({
    variant,
    onClick,
}: {
    variant: LibraryNavVariant;
    onClick?: () => void;
}) {
    const s = navStyles[variant];
    const className = cn(
        "squircle flex items-center rounded-[var(--radius-control)] text-left outline-none select-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
        s.item,
    );
    const content = (
        <>
            <MessageCircle
                className="size-4.5 shrink-0 text-foreground"
                aria-hidden="true"
            />
            <span className={cn("flex-1 font-medium text-strong", s.label)}>
                Ask
            </span>
        </>
    );
    return onClick ? (
        <button type="button" onClick={onClick} className={className}>
            {content}
        </button>
    ) : (
        <Link href={ASK_HREF} className={className}>
            {content}
        </Link>
    );
}

/**
 * The user's recorders and how their recordings arrive ("Via Plaud", or
 * "Not syncing" while Plaud has signed the user out). Renders nothing
 * without recorders.
 */
export function RecordersSection({
    devices,
    plaudNeedsReconnect,
    variant,
}: {
    devices: RecorderDevice[];
    plaudNeedsReconnect: boolean;
    variant: LibraryNavVariant;
}) {
    const headingId = useId();
    if (devices.length === 0) return null;
    const s = navStyles[variant];
    return (
        <section
            aria-labelledby={headingId}
            className="flex min-h-0 flex-col gap-0.5 select-none"
        >
            <h2
                id={headingId}
                className={cn(
                    "pb-1.5 font-medium text-muted-foreground",
                    s.heading,
                )}
            >
                Recorders
            </h2>
            <ul className="flex flex-col gap-0.5 overflow-y-auto">
                {devices.map((device) => (
                    <li
                        key={device.serialNumber}
                        className={cn("flex items-center", s.row)}
                    >
                        <span
                            className="flex h-8.5 w-6.5 shrink-0 items-center justify-center"
                            aria-hidden="true"
                        >
                            <span className="h-7 w-4 rounded-sm bg-accent" />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-px">
                            <span
                                className={cn(
                                    "truncate font-medium text-foreground",
                                    s.name,
                                )}
                            >
                                {device.name || device.model}
                            </span>
                            <span
                                className={cn(
                                    "flex items-center gap-1.5 text-muted-foreground",
                                    s.status,
                                )}
                            >
                                <StatusDot
                                    size="small"
                                    tone={
                                        plaudNeedsReconnect ? "idle" : "ready"
                                    }
                                />
                                {plaudNeedsReconnect
                                    ? "Not syncing"
                                    : "Via Plaud"}
                            </span>
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/**
 * Desktop sidebar for the dashboard: search, the Library entry, the
 * user's recorders and the account row. Follows the first-run rule:
 * with no recordings the count is hidden, and with no recorders the
 * Recorders section is left out. The phone menu drawer shows the same
 * Library entry and recorders.
 */
export function LibrarySidebar({
    recordingCount,
    devices,
    plaudNeedsReconnect,
    query,
    onQueryChange,
    onEnterSelectFirst,
    searchRef,
    onShowLibrary,
    isAdmin,
    userEmail,
    userName,
    isHosted,
    onOpenSettings,
    onSettingsIntent,
    onOpenShortcuts,
    onAsk,
    className,
}: LibrarySidebarProps) {
    const [collapsed, setCollapsed] = useSidebarCollapsed();

    if (collapsed) {
        const icon = "text-foreground";
        return (
            <aside
                className={cn(
                    "w-14 shrink-0 flex-col items-center gap-2 border-r border-border bg-surface/70 pt-4 pb-4 backdrop-blur-2xl",
                    className,
                )}
            >
                <Button
                    variant="ghost"
                    size="icon-compact"
                    className={icon}
                    aria-label="Expand sidebar"
                    onClick={() => setCollapsed(false)}
                >
                    <PanelLeftOpen className="size-4.5" />
                </Button>
                <Button
                    variant="ghost"
                    size="icon-compact"
                    className={icon}
                    aria-label="Library"
                    onClick={onShowLibrary}
                >
                    <TextAlignStart className="size-4.5" />
                </Button>
                {onAsk ? (
                    <Button
                        variant="ghost"
                        size="icon-compact"
                        className={icon}
                        aria-label="Ask"
                        onClick={onAsk}
                    >
                        <MessageCircle className="size-4.5" />
                    </Button>
                ) : (
                    <Button
                        variant="ghost"
                        size="icon-compact"
                        className={icon}
                        asChild
                    >
                        <Link href={ASK_HREF} aria-label="Ask">
                            <MessageCircle className="size-4.5" />
                        </Link>
                    </Button>
                )}
                <ThemeToggle
                    persist
                    className="mt-auto size-8 border-0 bg-transparent text-foreground hover:bg-accent"
                />
                <Button
                    variant="ghost"
                    size="icon-compact"
                    className={icon}
                    aria-label="Settings"
                    onClick={onOpenSettings}
                    onPointerEnter={onSettingsIntent}
                    onFocus={onSettingsIntent}
                >
                    <Settings className="size-4.5" />
                </Button>
            </aside>
        );
    }

    return (
        <aside
            className={cn(
                "w-62 shrink-0 flex-col justify-between border-r border-border bg-surface/70 px-3.5 backdrop-blur-2xl pt-5.5 pb-4",
                className,
            )}
        >
            <div className="flex min-h-0 flex-col gap-5.5">
                <div className="flex h-7 items-center justify-between pl-2">
                    <LogoWordmark className="h-5 w-auto text-strong" />
                    <Button
                        variant="ghost"
                        size="icon-compact"
                        className="text-muted-foreground"
                        aria-label="Collapse sidebar"
                        onClick={() => setCollapsed(true)}
                    >
                        <PanelLeftClose className="size-4.5" />
                    </Button>
                </div>

                <search className="squircle flex h-9.5 shrink-0 items-center gap-2.5 rounded-full bg-foreground/6 pr-2.5 pl-3 focus-within:ring-[3px] focus-within:ring-ring/50">
                    <Search
                        className="size-4.5 shrink-0 text-foreground"
                        aria-hidden="true"
                    />
                    <input
                        ref={searchRef}
                        type="search"
                        value={query}
                        onChange={(e) => onQueryChange(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                onEnterSelectFirst();
                            } else if (e.key === "Escape" && query) {
                                e.preventDefault();
                                onQueryChange("");
                            }
                        }}
                        placeholder="Search"
                        aria-label="Search recordings and transcripts"
                        className="min-w-0 flex-1 bg-transparent text-ui text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
                    />
                    {query ? (
                        <button
                            type="button"
                            onClick={() => {
                                onQueryChange("");
                                searchRef.current?.focus();
                            }}
                            aria-label="Clear search"
                            className="squircle flex size-5 items-center justify-center rounded-[var(--radius-small)] text-muted-foreground hover:text-foreground"
                        >
                            <X className="size-3.5" />
                        </button>
                    ) : (
                        <kbd className="squircle rounded-[var(--radius-small)] bg-accent px-1.5 py-0.5 font-sans text-xs text-muted-foreground select-none dark:bg-row-selected">
                            /
                        </kbd>
                    )}
                </search>

                <nav aria-label="Library" className="flex flex-col gap-0.5">
                    <LibraryNavItem
                        recordingCount={recordingCount}
                        onClick={onShowLibrary}
                        variant="sidebar"
                    />
                    <AskNavItem variant="sidebar" onClick={onAsk} />
                </nav>

                <RecordersSection
                    devices={devices}
                    plaudNeedsReconnect={plaudNeedsReconnect}
                    variant="sidebar"
                />
            </div>

            <div className="flex items-center gap-1">
                <UserMenu
                    isAdmin={isAdmin}
                    isHosted={isHosted}
                    userEmail={userEmail}
                    userName={userName}
                    onOpenShortcuts={onOpenShortcuts}
                />
                <ThemeToggle
                    persist
                    className="size-7 border-0 bg-transparent text-foreground hover:bg-accent"
                />
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon-compact"
                            onClick={onOpenSettings}
                            onPointerEnter={onSettingsIntent}
                            onFocus={onSettingsIntent}
                            aria-label="Settings"
                            className="text-foreground"
                        >
                            <Settings className="size-4.5" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top">Settings</TooltipContent>
                </Tooltip>
            </div>
        </aside>
    );
}
