"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { LibrarySidebar } from "@/components/dashboard/library-sidebar";
import { ShortcutsDialog } from "@/components/dashboard/shortcuts-dialog";
import type { RecorderDevice } from "@/types/device";

interface AppShellProps {
    recordingCount: number;
    devices: RecorderDevice[];
    plaudNeedsReconnect: boolean;
    isAdmin: boolean;
    isHosted: boolean;
    userEmail: string | null;
    userName: string | null;
    children: React.ReactNode;
}

/**
 * Keeps the desktop sidebar beside pages other than the Library, which
 * renders its own. Searching from here opens the Library with the query.
 */
export function AppShell({ children, ...sidebar }: AppShellProps) {
    const { push } = useRouter();
    const [query, setQuery] = useState("");
    const [shortcutsOpen, setShortcutsOpen] = useState(false);
    const searchRef = useRef<HTMLInputElement>(null);

    return (
        <div className="flex flex-1 flex-col lg:h-dvh lg:flex-row">
            <LibrarySidebar
                {...sidebar}
                className="hidden lg:flex"
                query={query}
                onQueryChange={setQuery}
                onEnterSelectFirst={() =>
                    push(`/dashboard?q=${encodeURIComponent(query)}`)
                }
                searchRef={searchRef}
                onShowLibrary={() => push("/dashboard")}
                onOpenSettings={() => push("/settings")}
                onSettingsIntent={() => undefined}
                onOpenShortcuts={() => setShortcutsOpen(true)}
            />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {children}
            </div>
            <ShortcutsDialog
                open={shortcutsOpen}
                onOpenChange={setShortcutsOpen}
            />
        </div>
    );
}
