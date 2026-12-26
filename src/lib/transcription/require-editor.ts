import { requireApiSession } from "@/lib/auth-server";
import { isHostedLockedOut } from "@/lib/entitlements";
import { AppError, ErrorCode } from "@/lib/errors";

/** The signed-in user's id, unless their hosted plan has lapsed. */
export async function requireEditor(request: Request): Promise<string> {
    const session = await requireApiSession(request);
    if (await isHostedLockedOut(session.user.id)) {
        throw new AppError(
            ErrorCode.ACCOUNT_LOCKED,
            "Your hosted plan has lapsed. Subscribe to resume editing, or export your data.",
            403,
        );
    }
    return session.user.id;
}
