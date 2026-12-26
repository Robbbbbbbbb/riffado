import { useCallback, useSyncExternalStore } from "react";

const KEY = "sidebar-collapsed";
const CHANGED = "sidebar-collapsed-change";

function subscribe(onChange: () => void) {
    window.addEventListener(CHANGED, onChange);
    window.addEventListener("storage", onChange);
    return () => {
        window.removeEventListener(CHANGED, onChange);
        window.removeEventListener("storage", onChange);
    };
}

function read() {
    try {
        return window.localStorage.getItem(KEY) === "1";
    } catch {
        return false;
    }
}

/** Whether the desktop sidebar is folded to a rail, kept in this browser. */
export function useSidebarCollapsed(): [boolean, (next: boolean) => void] {
    const collapsed = useSyncExternalStore(subscribe, read, () => false);
    const setCollapsed = useCallback((next: boolean) => {
        try {
            window.localStorage.setItem(KEY, next ? "1" : "0");
        } catch {
            return;
        }
        window.dispatchEvent(new Event(CHANGED));
    }, []);
    return [collapsed, setCollapsed];
}
