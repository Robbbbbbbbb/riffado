import { and, asc, count, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { plaudConnections, plaudDevices, recordings } from "@/db/schema";
import type { requireAuth } from "@/lib/auth-server";
import { env } from "@/lib/env";
import { isAdminEmail } from "@/lib/hosted/admin/guard";

/** What the sidebar shows on pages other than the Library. */
export async function loadShellProps(
    session: Awaited<ReturnType<typeof requireAuth>>,
) {
    const userId = session.user.id;
    const [[total], devices, [connection]] = await Promise.all([
        db
            .select({ value: count() })
            .from(recordings)
            .where(
                and(
                    eq(recordings.userId, userId),
                    isNull(recordings.deletedAt),
                ),
            ),
        db
            .select({
                serialNumber: plaudDevices.serialNumber,
                name: plaudDevices.name,
                model: plaudDevices.model,
            })
            .from(plaudDevices)
            .where(eq(plaudDevices.userId, userId))
            .orderBy(asc(plaudDevices.createdAt)),
        db
            .select({ invalidatedAt: plaudConnections.invalidatedAt })
            .from(plaudConnections)
            .where(eq(plaudConnections.userId, userId))
            .limit(1),
    ]);
    return {
        recordingCount: total?.value ?? 0,
        devices,
        plaudNeedsReconnect: connection?.invalidatedAt != null,
        isAdmin: isAdminEmail(session.user.email),
        userEmail: session.user.email ?? null,
        userName: session.user.name || null,
        isHosted: env.IS_HOSTED,
    };
}
