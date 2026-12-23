import { debounce } from "@excalidraw/common";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { NOTES_SAVE_TIMEOUT } from "../app_constants";

import { loadNoteSessionNotes, saveNoteSessionNotes } from "./noteSessions";

/**
 * The notes of the note session currently open.
 *
 * Notes belong to one session, so the text is reloaded whenever the open
 * session changes. The state lives above the panel rather than inside it, so
 * closing and reopening the panel doesn't throw away text that hasn't been
 * written out yet.
 */
export const useNoteSessionNotes = (sessionId: string | null) => {
  const [notes, setNotes] = useState("");
  /** the session `notes` currently holds the text of */
  const loadedForRef = useRef<string | null>(null);

  const save = useMemo(
    () =>
      debounce((id: string, value: string) => {
        void saveNoteSessionNotes(id, value);
      }, NOTES_SAVE_TIMEOUT),
    [],
  );

  useEffect(() => {
    if (!sessionId) {
      loadedForRef.current = null;
      setNotes("");
      return;
    }

    let cancelled = false;
    loadNoteSessionNotes(sessionId).then((value) => {
      if (!cancelled) {
        loadedForRef.current = sessionId;
        setNotes(value);
      }
    });

    return () => {
      cancelled = true;
      // write out the outgoing session's text before the id changes — the
      // debounced call still carries that session's id and value
      save.flush();
      loadedForRef.current = null;
    };
  }, [sessionId, save]);

  useEffect(() => {
    const flush = () => save.flush();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
    };
  }, [save]);

  const updateNotes = useCallback(
    (value: string) => {
      setNotes(value);
      // ignore edits racing a session switch: `notes` is still the other
      // session's text until the load above resolves
      if (sessionId && loadedForRef.current === sessionId) {
        save(sessionId, value);
      }
    },
    [sessionId, save],
  );

  return { notes, updateNotes };
};
