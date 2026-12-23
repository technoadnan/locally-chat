import { THEME } from "@excalidraw/excalidraw";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";

import { NotesPanel } from "../components/NotesPanel";

const renderPanel = (notes: string, onChange = vi.fn()) =>
  render(
    <NotesPanel
      open={true}
      sessionName="hero"
      notes={notes}
      theme={THEME.DARK}
      onChange={onChange}
      onClose={vi.fn()}
    />,
  );

const showPreview = () => {
  fireEvent.click(screen.getByTestId("notes-mode-preview"));
};

describe("NotesPanel", () => {
  it("renders nothing when closed", () => {
    const { container } = render(
      <NotesPanel
        open={false}
        sessionName="hero"
        notes="hidden"
        theme={THEME.LIGHT}
        onChange={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(container.querySelector(".notes-panel")).toBeNull();
  });

  it("edits as plain text and reports every keystroke", () => {
    const onChange = vi.fn();
    const { container } = renderPanel("# hi", onChange);

    const textarea = container.querySelector(
      ".notes-panel__textarea",
    ) as HTMLTextAreaElement;
    // the raw markdown is what you edit, not a rendered version of it
    expect(textarea.value).toBe("# hi");

    fireEvent.change(textarea, { target: { value: "# hi there" } });
    expect(onChange).toHaveBeenCalledWith("# hi there");
  });

  it("renders markdown in the preview", () => {
    const { container } = renderPanel(
      [
        "# Heading one",
        "",
        "Some **bold** and `inline code`.",
        "",
        "- one",
        "- two",
        "",
        "> a quote",
      ].join("\n"),
    );
    showPreview();

    const preview = container.querySelector(".notes-panel__preview")!;
    expect(preview.querySelector("h1")?.textContent).toBe("Heading one");
    expect(preview.querySelector("strong")?.textContent).toBe("bold");
    expect(preview.querySelector("code")?.textContent).toBe("inline code");
    expect(preview.querySelectorAll("li")).toHaveLength(2);
    expect(preview.querySelector("blockquote")?.textContent).toContain(
      "a quote",
    );
  });

  it("renders GitHub-flavoured tables and task lists", () => {
    const { container } = renderPanel(
      [
        "| col a | col b |",
        "| --- | --- |",
        "| 1 | 2 |",
        "",
        "- [ ] todo",
        "- [x] done",
      ].join("\n"),
    );
    showPreview();

    const preview = container.querySelector(".notes-panel__preview")!;
    expect(preview.querySelectorAll("td")).toHaveLength(2);
    expect(preview.querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
  });

  it("opens links in a new tab, safely", () => {
    const { container } = renderPanel("[a link](https://example.com)");
    showPreview();

    const link = container.querySelector(
      ".notes-panel__preview a",
    ) as HTMLAnchorElement;
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("does not render raw HTML embedded in notes", () => {
    const { container } = renderPanel(
      '<img src="x" onerror="window.__xss = true"><b>not bold</b>',
    );
    showPreview();

    const preview = container.querySelector(".notes-panel__preview")!;
    expect(preview.querySelector("img")).toBeNull();
    expect(preview.querySelector("b")).toBeNull();
    // it shows up as the text it is
    expect(preview.textContent).toContain("<b>not bold</b>");
  });

  it("says so when there is nothing to preview", () => {
    const { container } = renderPanel("   ");
    showPreview();
    expect(
      container.querySelector(".notes-panel__preview-empty")?.textContent,
    ).toBe("Nothing to preview yet.");
  });
});
