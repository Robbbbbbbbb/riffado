import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    authenticate: vi.fn(),
    loadLibrary: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: {} }));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/auth-request", () => ({
    authenticateRequest: mocks.authenticate,
}));
vi.mock("@/lib/library/library", () => ({
    loadLibrary: mocks.loadLibrary,
    toPassages: () => [],
}));
vi.mock("@/lib/v1/rate-limit", () => ({
    enforceV1IpRateLimit: async () => null,
    enforceV1AuthenticatedRateLimit: async () => null,
}));

import { POST } from "@/app/api/mcp/route";

const call = (body: object) =>
    POST(
        new Request("http://localhost/api/mcp", {
            method: "POST",
            body: JSON.stringify({ jsonrpc: "2.0", ...body }),
        }),
    );

describe("MCP endpoint", () => {
    beforeEach(() => {
        mocks.authenticate.mockResolvedValue({
            user: { id: "user-1" },
            via: "api-key",
        });
        mocks.loadLibrary.mockResolvedValue([]);
    });

    it("refuses a browser session", async () => {
        mocks.authenticate.mockResolvedValue({
            user: { id: "user-1" },
            via: "session",
        });
        const response = await call({ id: 1, method: "tools/list" });
        expect(response.status).toBe(401);
    });

    it("initializes and lists read-only tools", async () => {
        const hello = await call({
            id: 1,
            method: "initialize",
            params: { protocolVersion: "2025-03-26" },
        });
        expect((await hello.json()).result.protocolVersion).toBe("2025-03-26");

        const list = await call({ id: 2, method: "tools/list" });
        const { tools } = (await list.json()).result;
        expect(tools.map((t: { name: string }) => t.name)).toEqual([
            "search_transcripts",
            "list_recordings",
            "get_transcript",
        ]);
    });

    it("runs a tool against the key owner's library only", async () => {
        const response = await call({
            id: 3,
            method: "tools/call",
            params: { name: "list_recordings", arguments: {} },
        });
        expect(mocks.loadLibrary).toHaveBeenCalledWith("user-1");
        expect((await response.json()).result.isError).toBe(false);
    });

    it("accepts notifications and rejects unknown methods", async () => {
        const note = await call({ method: "notifications/initialized" });
        expect(note.status).toBe(202);
        const unknown = await call({ id: 4, method: "resources/list" });
        expect((await unknown.json()).error.code).toBe(-32601);
    });
});
