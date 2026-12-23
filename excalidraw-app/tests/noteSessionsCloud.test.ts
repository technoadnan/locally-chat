import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { resetCloudSyncAvailability } from "../data/cloudSync";
import {
  createNoteSession,
  deleteNoteSession,
  duplicateNoteSession,
  initializeNoteSessions,
  loadNoteSessionNotes,
  loadNoteSessionScene,
  loadNoteSessions,
  saveNoteSessionNotes,
  setActiveNoteSessionId,
  syncNoteSessionsFromCloud,
} from "../data/noteSessions";

type RemoteRow = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  scene: string | null;
  notes: string;
};

const row = (overrides: Partial<RemoteRow> & { id: string }): RemoteRow => ({
  name: overrides.id,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  scene: null,
  notes: "",
  ...overrides,
});

const sceneJSON = (elementIds: string[]) =>
  JSON.stringify({
    elements: elementIds.map(
      (id) =>
        ({ id, type: "rectangle", isDeleted: false } as ExcalidrawElement),
    ),
    appState: null,
  });

/** stands in for `worker/index.ts`, exercised through the real client */
const fakeWorker = (rows: RemoteRow[], { healthy = true } = {}) => {
  const puts: { id: string; body: any }[] = [];
  const deletes: string[] = [];

  const respond = (status: number, body: unknown) =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as Response);

  const fetchMock = vi.fn(async (input: any, init?: RequestInit) => {
    const path = String(input);
    const method = init?.method ?? "GET";

    if (path === "/api/health") {
      return healthy ? respond(200, { ok: true }) : respond(404, {});
    }
    if (path === "/api/sessions") {
      return respond(200, {
        sessions: rows.map(({ scene, notes, ...meta }) => meta),
      });
    }

    const id = decodeURIComponent(path.replace("/api/sessions/", ""));
    const existing = rows.find((candidate) => candidate.id === id);

    if (method === "PUT") {
      puts.push({ id, body: JSON.parse(String(init?.body)) });
      return respond(200, { id });
    }
    if (method === "DELETE") {
      deletes.push(id);
      return respond(200, { id, deleted: true });
    }
    if (!existing || existing.deletedAt !== null) {
      return respond(404, { error: "no such session" });
    }
    return respond(200, existing);
  });

  vi.stubGlobal("fetch", fetchMock);
  return { puts, deletes, fetchMock };
};

beforeEach(() => {
  localStorage.clear();
  resetCloudSyncAvailability();
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetCloudSyncAvailability();
});

describe("per-session notes", () => {
  it("keeps each session's notes separate", async () => {
    fakeWorker([], { healthy: false });
    const hero = createNoteSession("hero");
    const villain = createNoteSession("villain");

    await saveNoteSessionNotes(hero.id, "notes about hero");
    await saveNoteSessionNotes(villain.id, "notes about villain");

    expect(await loadNoteSessionNotes(hero.id)).toBe("notes about hero");
    expect(await loadNoteSessionNotes(villain.id)).toBe("notes about villain");
  });

  it("returns empty notes for a session that has none", async () => {
    fakeWorker([], { healthy: false });
    const session = createNoteSession("empty");
    expect(await loadNoteSessionNotes(session.id)).toBe("");
  });

  it("bumps the session's updatedAt when its notes change", async () => {
    fakeWorker([], { healthy: false });
    const session = createNoteSession("hero");
    const before = loadNoteSessions()[0].updatedAt;

    await new Promise((resolve) => setTimeout(resolve, 2));
    await saveNoteSessionNotes(session.id, "typed something");

    expect(loadNoteSessions()[0].updatedAt).toBeGreaterThan(before);
  });

  it("copies notes when a session is duplicated", async () => {
    fakeWorker([], { healthy: false });
    const session = createNoteSession("hero");
    await saveNoteSessionNotes(session.id, "notes about hero");

    const duplicate = await duplicateNoteSession(session.id);

    expect(duplicate).not.toBeNull();
    expect(await loadNoteSessionNotes(duplicate!.id)).toBe("notes about hero");
    // and they're independent from then on
    await saveNoteSessionNotes(duplicate!.id, "changed");
    expect(await loadNoteSessionNotes(session.id)).toBe("notes about hero");
  });

  it("deletes notes along with the session", async () => {
    fakeWorker([], { healthy: false });
    const session = createNoteSession("hero");
    const keeper = createNoteSession("keeper");
    await saveNoteSessionNotes(session.id, "notes about hero");

    await deleteNoteSession(session.id);

    expect(await loadNoteSessionNotes(session.id)).toBe("");
    expect(loadNoteSessions().map((s) => s.id)).toEqual([keeper.id]);
  });
});

describe("cloudflare sync", () => {
  it("does nothing when no worker is serving the app", async () => {
    const { puts } = fakeWorker([], { healthy: false });
    createNoteSession("local only");

    const outcome = await syncNoteSessionsFromCloud();

    expect(outcome).toEqual({ changed: false, activeChanged: false });
    expect(puts).toEqual([]);
  });

  it("pulls down a session this browser has never seen", async () => {
    fakeWorker([
      row({
        id: "remote-1",
        name: "hero",
        updatedAt: 500,
        scene: sceneJSON(["rect-1"]),
        notes: "notes from another device",
      }),
    ]);

    const outcome = await syncNoteSessionsFromCloud();

    expect(outcome.changed).toBe(true);
    expect(loadNoteSessions().map((session) => session.name)).toEqual(["hero"]);

    const scene = await loadNoteSessionScene("remote-1");
    expect(scene.elements.map((element) => element.id)).toEqual(["rect-1"]);
    expect(await loadNoteSessionNotes("remote-1")).toBe(
      "notes from another device",
    );
  });

  it("overwrites the local copy when the remote one is newer", async () => {
    fakeWorker([], { healthy: false });
    const session = createNoteSession("hero");
    await saveNoteSessionNotes(session.id, "stale local notes");
    const localUpdatedAt = loadNoteSessions()[0].updatedAt;

    vi.unstubAllGlobals();
    resetCloudSyncAvailability();
    fakeWorker([
      row({
        id: session.id,
        name: "hero (from laptop)",
        updatedAt: localUpdatedAt + 1000,
        scene: sceneJSON(["rect-from-laptop"]),
        notes: "fresher notes",
      }),
    ]);

    const outcome = await syncNoteSessionsFromCloud();

    expect(outcome.changed).toBe(true);
    expect(loadNoteSessions()[0].name).toBe("hero (from laptop)");
    expect(await loadNoteSessionNotes(session.id)).toBe("fresher notes");
  });

  it("keeps the local copy when it is the newer one", async () => {
    fakeWorker([], { healthy: false });
    const session = createNoteSession("hero");
    await saveNoteSessionNotes(session.id, "newest local notes");
    const localUpdatedAt = loadNoteSessions()[0].updatedAt;

    vi.unstubAllGlobals();
    resetCloudSyncAvailability();
    const { puts } = fakeWorker([
      row({ id: session.id, name: "hero", updatedAt: localUpdatedAt - 1000 }),
    ]);

    const outcome = await syncNoteSessionsFromCloud();

    expect(outcome.changed).toBe(false);
    expect(await loadNoteSessionNotes(session.id)).toBe("newest local notes");
    // the newer local copy is not uploaded by the pull itself — the pending
    // push queued by `saveNoteSessionNotes` does that
    expect(puts.every((put) => put.id === session.id)).toBe(true);
  });

  it("removes a session that was deleted on another device", async () => {
    fakeWorker([], { healthy: false });
    const doomed = createNoteSession("doomed");
    const keeper = createNoteSession("keeper");
    setActiveNoteSessionId(doomed.id);
    const deletedAt = loadNoteSessions().find(
      (session) => session.id === doomed.id,
    )!.updatedAt;

    vi.unstubAllGlobals();
    resetCloudSyncAvailability();
    fakeWorker([
      row({
        id: doomed.id,
        name: "",
        updatedAt: deletedAt + 1,
        deletedAt: deletedAt + 1,
      }),
      row({ id: keeper.id, name: "keeper", updatedAt: 1 }),
    ]);

    const outcome = await syncNoteSessionsFromCloud();

    expect(outcome.changed).toBe(true);
    expect(outcome.activeChanged).toBe(true);
    expect(loadNoteSessions().map((session) => session.id)).toEqual([
      keeper.id,
    ]);
  });

  it("ignores a remote deletion of a session edited since", async () => {
    fakeWorker([], { healthy: false });
    const session = createNoteSession("hero");
    await saveNoteSessionNotes(session.id, "edited after the deletion");
    const localUpdatedAt = loadNoteSessions()[0].updatedAt;

    vi.unstubAllGlobals();
    resetCloudSyncAvailability();
    fakeWorker([
      row({
        id: session.id,
        name: "",
        updatedAt: localUpdatedAt - 1000,
        deletedAt: localUpdatedAt - 1000,
      }),
    ]);

    const outcome = await syncNoteSessionsFromCloud();

    expect(outcome.changed).toBe(false);
    expect(loadNoteSessions().map((s) => s.id)).toEqual([session.id]);
  });

  it("uploads sessions the worker has never seen", async () => {
    fakeWorker([], { healthy: false });
    const session = createNoteSession("hero");
    await saveNoteSessionNotes(session.id, "notes about hero");

    vi.unstubAllGlobals();
    resetCloudSyncAvailability();
    const { puts } = fakeWorker([]);

    await syncNoteSessionsFromCloud();

    const pushed = puts.find((put) => put.id === session.id);
    expect(pushed).toBeDefined();
    expect(pushed!.body.name).toBe("hero");
    expect(pushed!.body.notes).toBe("notes about hero");
  });

  it("deletes the remote copy when a session is deleted here", async () => {
    const { deletes } = fakeWorker([]);
    const doomed = createNoteSession("doomed");
    createNoteSession("keeper");

    await deleteNoteSession(doomed.id);
    // the remote delete is fire-and-forget; let it settle
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(deletes).toContain(doomed.id);
  });

  it("adopts an existing cloud workspace instead of starting a blank note", async () => {
    fakeWorker([
      row({
        id: "remote-1",
        name: "hero",
        updatedAt: 10,
        notes: "from the cloud",
      }),
      row({ id: "remote-2", name: "villain", updatedAt: 20 }),
    ]);

    const session = await initializeNoteSessions();

    // most recently updated wins, and no spurious "Untitled note" is created
    expect(session.name).toBe("villain");
    expect(loadNoteSessions().map((s) => s.name)).toEqual(["villain", "hero"]);
    expect(await loadNoteSessionNotes("remote-1")).toBe("from the cloud");
  });

  it("starts a blank note when the cloud workspace is empty too", async () => {
    fakeWorker([]);

    const session = await initializeNoteSessions();

    expect(loadNoteSessions().map((s) => s.id)).toEqual([session.id]);
  });

  it("sends the workspace key with every request", async () => {
    const { fetchMock } = fakeWorker([]);

    await syncNoteSessionsFromCloud();

    expect(fetchMock.mock.calls.length).toBeGreaterThan(0);
    for (const [, init] of fetchMock.mock.calls) {
      expect((init as any).headers["x-workspace-id"]).toMatch(
        /^[0-9a-f]{24,64}$/,
      );
    }
  });
});
