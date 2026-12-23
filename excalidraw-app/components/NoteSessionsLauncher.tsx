import {
  file as fileIcon,
  TextIcon,
} from "@excalidraw/excalidraw/components/icons";
import clsx from "clsx";
import React from "react";

import "./NoteSessionsLauncher.scss";

export type NoteSessionsLauncherProps = {
  notesOpen: boolean;
  onOpenSessions: () => void;
  onToggleNotes: () => void;
};

/**
 * The floating buttons next to the hamburger menu: one opens the list of note
 * sessions, the other the notes of the session that's open.
 *
 * Rendered through Excalidraw's `renderTopLeftUI`, which puts them in the same
 * row as the hamburger (CSS `order` moves them to its right).
 */
export const NoteSessionsLauncher = React.memo(
  ({ notesOpen, onOpenSessions, onToggleNotes }: NoteSessionsLauncherProps) => {
    return (
      <div className="note-sessions-launcher">
        <button
          type="button"
          className="dropdown-menu-button"
          onClick={onOpenSessions}
          title="Note sessions"
          aria-label="Note sessions"
          data-testid="note-sessions-trigger"
        >
          {fileIcon}
        </button>
        <button
          type="button"
          className={clsx("dropdown-menu-button", {
            "note-sessions-launcher__button--active": notesOpen,
          })}
          onClick={onToggleNotes}
          title="Notes for this note session"
          aria-label="Notes for this note session"
          aria-pressed={notesOpen}
          data-testid="note-sessions-notes-trigger"
        >
          {TextIcon}
        </button>
      </div>
    );
  },
);
