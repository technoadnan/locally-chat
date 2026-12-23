import { THEME } from "@excalidraw/excalidraw";
import { CloseIcon } from "@excalidraw/excalidraw/components/icons";
import clsx from "clsx";
import React, { useEffect, useRef } from "react";

import type { Theme } from "@excalidraw/element/types";

import "./NotesPanel.scss";

export type NotesPanelProps = {
  open: boolean;
  /** name of the note session these notes belong to */
  sessionName: string;
  notes: string;
  theme: Theme;
  onChange: (notes: string) => void;
  onClose: () => void;
};

/**
 * Free text attached to a single note session, shown over the left 60% of the
 * window. Saving is handled by `useNoteSessionNotes`, so every keystroke here
 * ends up in the session's own notes rather than in a shared scratchpad.
 */
export const NotesPanel = React.memo(
  ({ open, sessionName, notes, theme, onChange, onClose }: NotesPanelProps) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
      if (open) {
        textareaRef.current?.focus();
      }
    }, [open]);

    if (!open) {
      return null;
    }

    return (
      <aside
        className={clsx("notes-panel", {
          "notes-panel--dark": theme === THEME.DARK,
        })}
        aria-label={`Notes for ${sessionName}`}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <header className="notes-panel__header">
          <div className="notes-panel__title">
            <span className="notes-panel__label">Notes</span>
            <span className="notes-panel__session" title={sessionName}>
              {sessionName}
            </span>
          </div>
          <button
            type="button"
            className="notes-panel__close"
            onClick={onClose}
            title="Close notes"
            aria-label="Close notes"
          >
            {CloseIcon}
          </button>
        </header>
        <textarea
          ref={textareaRef}
          className="notes-panel__textarea"
          value={notes}
          placeholder={`Notes for "${sessionName}" — only this note session sees them.`}
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
      </aside>
    );
  },
);
