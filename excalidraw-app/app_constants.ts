// time constants (ms)
export const SAVE_TO_LOCAL_STORAGE_TIMEOUT = 300;
/** how long edits are coalesced before being pushed to the Cloudflare Worker */
export const CLOUD_PUSH_TIMEOUT = 1500;
/** how long typing in the notes panel is coalesced before it is persisted */
export const NOTES_SAVE_TIMEOUT = 400;
export const INITIAL_SCENE_UPDATE_TIMEOUT = 5000;
export const FILE_UPLOAD_TIMEOUT = 300;
export const LOAD_IMAGES_TIMEOUT = 500;
export const SYNC_FULL_SCENE_INTERVAL_MS = 20000;
export const SYNC_BROWSER_TABS_TIMEOUT = 50;
export const CURSOR_SYNC_TIMEOUT = 33; // ~30fps
export const DELETED_ELEMENT_TIMEOUT = 24 * 60 * 60 * 1000; // 1 day

// should be aligned with MAX_ALLOWED_FILE_BYTES
export const FILE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024; // 4 MiB
// 1 year (https://stackoverflow.com/a/25201898/927631)
export const FILE_CACHE_MAX_AGE_SEC = 31536000;

export const WS_EVENTS = {
  SERVER_VOLATILE: "server-volatile-broadcast",
  SERVER: "server-broadcast",
  USER_FOLLOW_CHANGE: "user-follow",
  USER_FOLLOW_ROOM_CHANGE: "user-follow-room-change",
} as const;

export enum WS_SUBTYPES {
  INVALID_RESPONSE = "INVALID_RESPONSE",
  INIT = "SCENE_INIT",
  UPDATE = "SCENE_UPDATE",
  MOUSE_LOCATION = "MOUSE_LOCATION",
  IDLE_STATUS = "IDLE_STATUS",
  USER_VISIBLE_SCENE_BOUNDS = "USER_VISIBLE_SCENE_BOUNDS",
}

export const FIREBASE_STORAGE_PREFIXES = {
  shareLinkFiles: `/files/shareLinks`,
  collabFiles: `/files/rooms`,
};

export const ROOM_ID_BYTES = 10;

export const STORAGE_KEYS = {
  LOCAL_STORAGE_COLLAB: "excalidraw-collab",
  LOCAL_STORAGE_THEME: "excalidraw-theme",
  LOCAL_STORAGE_DEBUG: "excalidraw-debug",
  /** index of all note sessions (metadata only, scenes live in indexedDB) */
  LOCAL_STORAGE_NOTE_SESSIONS: "excalidraw-note-sessions",
  /** id of the note session currently open */
  LOCAL_STORAGE_ACTIVE_NOTE_SESSION: "excalidraw-note-session-active",
  /** opaque key identifying this browser's workspace on the Cloudflare Worker */
  LOCAL_STORAGE_WORKSPACE: "excalidraw-note-workspace",
  VERSION_DATA_STATE: "version-dataState",
  VERSION_FILES: "version-files",
  VERSION_NOTE_SESSIONS: "version-noteSessions",

  IDB_LIBRARY: "excalidraw-library",
  IDB_TTD_CHATS: "excalidraw-ttd-chats",
  /** scene data (elements + appState), keyed by note session id */
  IDB_NOTE_SESSIONS: "excalidraw-note-session-scenes",
  /** typed notes, keyed by note session id */
  IDB_NOTE_SESSION_NOTES: "excalidraw-note-session-notes",

  // do not use apart from migrations
  __LEGACY_LOCAL_STORAGE_LIBRARY: "excalidraw-library",
  __LEGACY_LOCAL_STORAGE_ELEMENTS: "excalidraw",
  __LEGACY_LOCAL_STORAGE_APP_STATE: "excalidraw-state",
} as const;

/** sidebar tab listing the locally-stored note sessions */
export const NOTE_SESSIONS_SIDEBAR_TAB = "note-sessions";
