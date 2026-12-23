/**
 * Transport for the Cloudflare-backed copy of the note sessions.
 *
 * This module knows how to talk to `worker/index.ts` and nothing else — the
 * merge between the local (indexedDB) copy and the remote one lives in
 * `noteSessions.ts`, which owns local storage.
 *
 * A *workspace id* is an opaque random string this browser mints for itself on
 * first use. It is the only thing that identifies (and guards) a workspace on
 * the server, so:
 *
 * - copy it to another browser to see the same note sessions there;
 * - treat it like a password — anyone who has it can read and write the
 *   workspace. There is no account system.
 */

import { atom } from "../app-jotai";
import { STORAGE_KEYS } from "../app_constants";

export type RemoteSessionMeta = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** set when the session was deleted on another device */
  deletedAt: number | null;
};

export type RemoteSession = RemoteSessionMeta & {
  /** JSON-encoded `{ elements, appState }`, or null if never saved */
  scene: string | null;
  notes: string;
};

export type CloudSyncState =
  /** we haven't probed the Worker yet */
  | { status: "unknown" }
  /** no Worker answering /api/health — the app runs local-only */
  | { status: "unavailable" }
  | { status: "syncing" }
  | { status: "synced"; at: number }
  | { status: "error"; message: string };

export const cloudSyncStateAtom = atom<CloudSyncState>({ status: "unknown" });

const WORKSPACE_ID_BYTES = 16; // 32 hex chars, within the Worker's 24..64 range

const randomWorkspaceId = () => {
  const bytes = new Uint8Array(WORKSPACE_ID_BYTES);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

export const getWorkspaceId = (): string => {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_WORKSPACE);
    if (existing && /^[0-9a-f]{24,64}$/.test(existing)) {
      return existing;
    }
    const created = randomWorkspaceId();
    localStorage.setItem(STORAGE_KEYS.LOCAL_STORAGE_WORKSPACE, created);
    return created;
  } catch (error: any) {
    console.error(error);
    // storage is unavailable — stay functional, just don't persist the id
    return randomWorkspaceId();
  }
};

/**
 * Points this browser at an existing workspace. Returns false if the id isn't
 * one the Worker would accept.
 */
export const setWorkspaceId = (id: string): boolean => {
  const normalized = id.trim().toLowerCase();
  if (!/^[0-9a-f]{24,64}$/.test(normalized)) {
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEYS.LOCAL_STORAGE_WORKSPACE, normalized);
    return true;
  } catch (error: any) {
    console.error(error);
    return false;
  }
};

const request = async (
  path: string,
  init?: RequestInit,
): Promise<Response | null> => {
  try {
    return await fetch(`/api${path}`, {
      ...init,
      headers: {
        "x-workspace-id": getWorkspaceId(),
        ...init?.headers,
      },
    });
  } catch (error: any) {
    // offline, or no Worker in front of these assets
    return null;
  }
};

let availability: Promise<boolean> | null = null;

/**
 * Whether a Worker is serving the API. Probed once per page load: in `yarn
 * start` (plain vite, no Worker) and in any static-only deployment this is
 * false and the app simply stays local-only.
 */
export const isCloudSyncAvailable = (): Promise<boolean> => {
  if (!availability) {
    availability = (async () => {
      const response = await request("/health");
      return !!response?.ok;
    })();
  }
  return availability;
};

/** forces the next `isCloudSyncAvailable()` to probe again */
export const resetCloudSyncAvailability = () => {
  availability = null;
};

export const fetchRemoteIndex = async (): Promise<RemoteSessionMeta[]> => {
  const response = await request("/sessions");
  if (!response?.ok) {
    throw new Error(
      response ? `server returned ${response.status}` : "server unreachable",
    );
  }
  const body = (await response.json()) as { sessions?: RemoteSessionMeta[] };
  return Array.isArray(body.sessions) ? body.sessions : [];
};

export const fetchRemoteSession = async (
  id: string,
): Promise<RemoteSession | null> => {
  const response = await request(`/sessions/${encodeURIComponent(id)}`);
  if (response?.status === 404) {
    return null;
  }
  if (!response?.ok) {
    throw new Error(
      response ? `server returned ${response.status}` : "server unreachable",
    );
  }
  return (await response.json()) as RemoteSession;
};

export type PushResult = "pushed" | "stale" | "too-large";

export const pushRemoteSession = async (
  meta: { id: string; name: string; createdAt: number; updatedAt: number },
  payload: { scene?: string | null; notes?: string },
): Promise<PushResult> => {
  const response = await request(`/sessions/${encodeURIComponent(meta.id)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: meta.name,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt,
      ...payload,
    }),
  });

  if (response?.status === 409) {
    // another device has a newer copy; the next pull will bring it down
    return "stale";
  }
  if (response?.status === 413) {
    return "too-large";
  }
  if (!response?.ok) {
    throw new Error(
      response ? `server returned ${response.status}` : "server unreachable",
    );
  }
  return "pushed";
};

export const deleteRemoteSession = async (id: string): Promise<void> => {
  const response = await request(`/sessions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!response?.ok) {
    throw new Error(
      response ? `server returned ${response.status}` : "server unreachable",
    );
  }
};
