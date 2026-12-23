/**
 * Cloudflare Worker backing the app's note sessions.
 *
 * The browser keeps working offline against indexedDB; this Worker is the
 * durable copy, so a note session survives clearing site data and shows up on
 * another device that knows the same workspace key.
 *
 * Storage is a Durable Object with a SQLite store, one object per workspace
 * (`DurableObjectNamespace.idFromName(workspaceId)`). Durable Objects are
 * created by the `migrations` block in `wrangler.jsonc` when the Worker is
 * deployed, so — unlike D1 or KV — there is no resource to create by hand and
 * no id to paste into the config before `wrangler deploy` works.
 *
 * A workspace id is an opaque random string the browser mints for itself (see
 * `excalidraw-app/data/cloudSync.ts`); it is the only thing guarding a
 * workspace, so treat it like a password. There is no account system.
 */

export interface Env {
  /** static assets built by `yarn build:app` */
  ASSETS: Fetcher;
  NOTES: DurableObjectNamespace;
}

/** keep in step with `WORKSPACE_ID_BYTES` on the client */
const WORKSPACE_ID_RE = /^[0-9a-f]{24,64}$/;

/** a scene plus its notes, JSON-encoded; Durable Object rows cap out at ~2MB */
const MAX_BODY_BYTES = 1_500_000;

const json = (body: unknown, init?: ResponseInit) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // the workspace id is a bearer secret — never let a shared cache hold a
      // response keyed only by URL
      "cache-control": "no-store",
      ...init?.headers,
    },
  });

const error = (status: number, message: string) =>
  json({ error: message }, { status });

type SessionRow = {
  id: string;
  name: string;
  created_at: number;
  updated_at: number;
  scene: string | null;
  notes: string;
  deleted_at: number | null;
};

export type RemoteSessionMeta = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
};

export type RemoteSession = RemoteSessionMeta & {
  /** JSON-encoded `{ elements, appState }`, or null if never saved */
  scene: string | null;
  notes: string;
};

const toMeta = (row: SessionRow): RemoteSessionMeta => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  deletedAt: row.deleted_at,
});

export class NotesStore {
  private sql: SqlStorage;

  constructor(state: DurableObjectState, _env: Env) {
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        scene TEXT,
        notes TEXT NOT NULL DEFAULT '',
        deleted_at INTEGER
      );
    `);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    // the Worker rewrites the path to /sessions or /sessions/<id>
    const [, root, id] = url.pathname.split("/");

    if (root !== "sessions") {
      return error(404, "not found");
    }

    if (!id) {
      if (request.method !== "GET") {
        return error(405, "method not allowed");
      }
      return json({ sessions: this.listSessions() });
    }

    switch (request.method) {
      case "GET":
        return this.getSession(id);
      case "PUT":
        return this.putSession(id, request);
      case "DELETE":
        return this.deleteSession(id);
      default:
        return error(405, "method not allowed");
    }
  }

  private listSessions(): RemoteSessionMeta[] {
    const rows = this.sql
      .exec<SessionRow>(
        `SELECT id, name, created_at, updated_at, NULL AS scene, '' AS notes, deleted_at
           FROM sessions ORDER BY updated_at DESC`,
      )
      .toArray();
    return rows.map(toMeta);
  }

  private getSession(id: string): Response {
    const row = this.sql
      .exec<SessionRow>(`SELECT * FROM sessions WHERE id = ?`, id)
      .toArray()[0];

    if (!row || row.deleted_at !== null) {
      return error(404, "no such session");
    }

    const session: RemoteSession = {
      ...toMeta(row),
      scene: row.scene,
      notes: row.notes,
    };
    return json(session);
  }

  private async putSession(id: string, request: Request): Promise<Response> {
    let body: Partial<RemoteSession>;
    try {
      body = (await request.json()) as Partial<RemoteSession>;
    } catch {
      return error(400, "invalid JSON body");
    }

    const name = typeof body.name === "string" ? body.name : null;
    const createdAt = Number(body.createdAt);
    const updatedAt = Number(body.updatedAt);

    if (
      name === null ||
      !Number.isFinite(createdAt) ||
      !Number.isFinite(updatedAt)
    ) {
      return error(400, "name, createdAt and updatedAt are required");
    }

    const existing = this.sql
      .exec<SessionRow>(`SELECT * FROM sessions WHERE id = ?`, id)
      .toArray()[0];

    // last write wins, but never let a stale client resurrect or roll back a
    // session that another device has since changed
    if (existing && existing.updated_at > updatedAt) {
      return json({ ...toMeta(existing), stale: true }, { status: 409 });
    }

    const scene =
      body.scene === undefined ? existing?.scene ?? null : body.scene;
    const notes = body.notes === undefined ? existing?.notes ?? "" : body.notes;

    if (scene !== null && typeof scene !== "string") {
      return error(400, "scene must be a JSON string or null");
    }
    if (typeof notes !== "string") {
      return error(400, "notes must be a string");
    }

    this.sql.exec(
      `INSERT INTO sessions (id, name, created_at, updated_at, scene, notes, deleted_at)
            VALUES (?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at,
            scene = excluded.scene,
            notes = excluded.notes,
            deleted_at = NULL`,
      id,
      name,
      createdAt,
      updatedAt,
      scene,
      notes,
    );

    return json({ id, name, createdAt, updatedAt, deletedAt: null });
  }

  private deleteSession(id: string): Response {
    // tombstone rather than delete, so another device that still has this
    // session locally removes it instead of re-uploading it
    this.sql.exec(
      `INSERT INTO sessions (id, name, created_at, updated_at, scene, notes, deleted_at)
            VALUES (?, '', ?, ?, NULL, '', ?)
       ON CONFLICT(id) DO UPDATE SET
            scene = NULL,
            notes = '',
            updated_at = excluded.updated_at,
            deleted_at = excluded.deleted_at`,
      id,
      Date.now(),
      Date.now(),
      Date.now(),
    );
    return json({ id, deleted: true });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/")) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404 || request.method !== "GET") {
        return asset;
      }
      // single-page-application fallback: an unknown path is a client-side
      // route, not a missing file
      return env.ASSETS.fetch(new URL("/index.html", url));
    }

    if (url.pathname === "/api/health") {
      return json({ ok: true });
    }

    if (!url.pathname.startsWith("/api/sessions")) {
      return error(404, "not found");
    }

    const workspace = request.headers.get("x-workspace-id");
    if (!workspace || !WORKSPACE_ID_RE.test(workspace)) {
      return error(400, "missing or malformed x-workspace-id header");
    }

    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_BODY_BYTES) {
      return error(413, "scene too large to store");
    }

    const stub = env.NOTES.get(env.NOTES.idFromName(workspace));
    // hand the Durable Object a path it owns, so its router doesn't have to
    // know about the /api prefix
    const forwarded = new URL(url);
    forwarded.pathname = url.pathname.slice("/api".length);

    return stub.fetch(new Request(forwarded, request));
  },
};
