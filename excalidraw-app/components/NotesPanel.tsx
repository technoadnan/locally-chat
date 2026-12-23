import { THEME } from "@excalidraw/excalidraw";
import { CloseIcon } from "@excalidraw/excalidraw/components/icons";
import clsx from "clsx";
import React, { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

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

type Mode = "write" | "preview";

/**
 * Free text attached to a single note session, shown over the left 60% of the
 * window. Saving is handled by `useNoteSessionNotes`, so every keystroke here
 * ends up in the session's own notes rather than in a shared scratchpad.
 *
 * Notes are markdown. They are *stored* as the text the user typed — the
 * preview only renders it — so nothing is lost if the renderer ever changes.
 */
export const NotesPanel = React.memo(
  ({ open, sessionName, notes, theme, onChange, onClose }: NotesPanelProps) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const [mode, setMode] = useState<Mode>("write");

    useEffect(() => {
      if (open && mode === "write") {
        textareaRef.current?.focus();
      }
    }, [open, mode]);

    // a different note session means different text; don't leave the user
    // staring at a preview of notes they didn't open
    useEffect(() => {
      setMode("write");
    }, [sessionName]);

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

          <div className="notes-panel__modes" role="tablist">
            {(["write", "preview"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                className={clsx("notes-panel__mode", {
                  "notes-panel__mode--active": mode === value,
                })}
                onClick={() => setMode(value)}
                data-testid={`notes-mode-${value}`}
              >
                {value === "write" ? "Write" : "Preview"}
              </button>
            ))}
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

        {mode === "write" ? (
          <textarea
            ref={textareaRef}
            className="notes-panel__textarea"
            value={notes}
            placeholder={`Notes for "${sessionName}" — markdown works here, and only this note session sees them.`}
            spellCheck={false}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : (
          <div className="notes-panel__preview">
            {notes.trim() ? (
              <Markdown
                remarkPlugins={[remarkGfm]}
                // react-markdown renders to React elements and ignores raw
                // HTML unless rehype-raw is added, so notes can't inject
                // markup into the app
                components={{
                  a: ({ node, children, ...props }) => (
                    <a {...props} target="_blank" rel="noopener noreferrer">
                      {children}
                    </a>
                  ),
                }}
              >
                {notes}
              </Markdown>
            ) : (
              <p className="notes-panel__preview-empty">
                Nothing to preview yet.
              </p>
            )}
          </div>
        )}
      </aside>
    );
  },
);
