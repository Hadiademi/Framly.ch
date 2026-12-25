import { beforeEach, describe, expect, it, vi } from "vitest";

const { getClaims, getUser, rpc } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  // One request per test: nothing to share between calls.
  cache: <T>(fn: T) => fn,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getClaims, getUser }, rpc }),
}));

import { getFreshUser, getProfile, getSessionUser } from "./auth";

beforeEach(() => {
  vi.clearAllMocks();
  getClaims.mockResolvedValue({ data: { claims: { sub: "u1", email: "alt@example.ch" } } });
});

describe("getSessionUser", () => {
  it("reads the person from the verified token, without asking the auth server", async () => {
    expect(await getSessionUser()).toEqual({ id: "u1" });
    expect(getUser).not.toHaveBeenCalled();
  });

  it("is null without a session or with a token that does not verify", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });
    expect(await getSessionUser()).toBeNull();
    getClaims.mockResolvedValue({ data: null, error: new Error("invalid signature") });
    expect(await getSessionUser()).toBeNull();
  });

  it("is null for a cookie that holds no token at all, instead of failing every page", async () => {
    getClaims.mockRejectedValue(new SyntaxError("Unexpected token"));
    expect(await getSessionUser()).toBeNull();
  });
});

describe("getFreshUser", () => {
  it("asks the auth server", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", email: "neu@example.ch" } } });
    expect(await getFreshUser()).toEqual({ id: "u1", email: "neu@example.ch" });
    expect(getClaims).not.toHaveBeenCalled();
  });
});

describe("getProfile", () => {
  it("returns the caller's own row", async () => {
    rpc.mockResolvedValue({ data: { id: "u1", role: "client" } });
    expect(await getProfile()).toEqual({ id: "u1", role: "client" });
  });

  it("is null for a deleted account whose token has not run out yet", async () => {
    rpc.mockResolvedValue({ data: { id: null, role: null, display_name: null } });
    expect(await getProfile()).toBeNull();
  });

  it("does not ask the database without a session", async () => {
    getClaims.mockResolvedValue({ data: null });
    expect(await getProfile()).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
});
