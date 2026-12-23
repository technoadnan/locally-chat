import { DefaultSidebar, Sidebar } from "@excalidraw/excalidraw";
import { file as fileIcon } from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";

import { NOTE_SESSIONS_SIDEBAR_TAB } from "../app_constants";

import { NoteSessionsPanel } from "./NoteSessionsPanel";

import type { NoteSessionsPanelProps } from "./NoteSessionsPanel";

export const AppSidebar = (props: { noteSessions: NoteSessionsPanelProps }) => {
  const { openSidebar } = useUIAppState();

  return (
    <DefaultSidebar>
      <DefaultSidebar.TabTriggers>
        <Sidebar.TabTrigger
          tab={NOTE_SESSIONS_SIDEBAR_TAB}
          title="Note sessions"
          style={{
            opacity: openSidebar?.tab === NOTE_SESSIONS_SIDEBAR_TAB ? 1 : 0.4,
          }}
        >
          {fileIcon}
        </Sidebar.TabTrigger>
      </DefaultSidebar.TabTriggers>
      <Sidebar.Tab tab={NOTE_SESSIONS_SIDEBAR_TAB}>
        <NoteSessionsPanel {...props.noteSessions} />
      </Sidebar.Tab>
    </DefaultSidebar>
  );
};
