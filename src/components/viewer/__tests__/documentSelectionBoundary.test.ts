import { describe, expect, it } from "vitest";
import {
  isDesktopSelectionInViewerContent,
  isMobileSelectionInViewerContent,
  shouldDismissFloatingExtractForMouseEvent,
  shouldDismissViewerSelectionForMouseEvent,
} from "../documentSelectionBoundary";

function makeDomFixture() {
  const host = document.createElement("div");
  host.innerHTML = `
    <div id="viewer-root">
      <div data-document-content="true">
        <div class="prose"><p id="viewer-text">Document transcript text</p></div>
      </div>
    </div>
    <div data-assistant-panel="true">
      <div class="prose"><p id="assistant-text">Assistant response text</p></div>
    </div>
    <div data-extract-button="true"><button id="extract-btn">Create Extract</button></div>
    <div class="context-menu"><button id="ctx-item">Copy</button></div>
    <div role="dialog"><p id="dialog-text">Dialog</p></div>
  `;
  return {
    host,
    viewerRoot: host.querySelector("#viewer-root")!,
    viewerText: host.querySelector("#viewer-text")!.firstChild!,
    assistantText: host.querySelector("#assistant-text")!.firstChild!,
    extractBtn: host.querySelector("#extract-btn")!,
    ctxItem: host.querySelector("#ctx-item")!,
    dialogText: host.querySelector("#dialog-text")!,
  };
}

describe("documentSelectionBoundary", () => {
  it("ignores desktop selections anchored inside the Assistant panel", () => {
    const { viewerRoot, assistantText } = makeDomFixture();
    const selection = {
      rangeCount: 1,
      anchorNode: assistantText,
      focusNode: assistantText,
      toString: () => "Assistant response text",
    } as unknown as Selection;

    expect(isDesktopSelectionInViewerContent(selection, viewerRoot)).toBe(false);
  });

  it("accepts desktop selections anchored inside the DocumentViewer content root", () => {
    const { viewerRoot, viewerText } = makeDomFixture();
    const selection = {
      rangeCount: 1,
      anchorNode: viewerText,
      focusNode: viewerText,
      toString: () => "Document transcript text",
    } as unknown as Selection;

    expect(isDesktopSelectionInViewerContent(selection, viewerRoot)).toBe(true);
  });

  it("ignores mobile .prose selections inside the Assistant panel while accepting viewer .prose selections", () => {
    const { viewerRoot, viewerText, assistantText } = makeDomFixture();
    const assistantSelection = {
      rangeCount: 1,
      anchorNode: assistantText,
      focusNode: assistantText,
      toString: () => "Assistant response text",
    } as unknown as Selection;
    const viewerSelection = {
      rangeCount: 1,
      anchorNode: viewerText,
      focusNode: viewerText,
      toString: () => "Document transcript text",
    } as unknown as Selection;

    expect(isMobileSelectionInViewerContent(assistantSelection, viewerRoot)).toBe(false);
    expect(isMobileSelectionInViewerContent(viewerSelection, viewerRoot)).toBe(true);
  });

  it("does not dismiss viewer selection on mousedown inside the Assistant panel, extract button, dialog, or context menu", () => {
    const { viewerText, assistantText, extractBtn, ctxItem, dialogText } = makeDomFixture();

    function dismisses(target: Node, init?: MouseEventInit) {
      const event = new MouseEvent("mousedown", init);
      target.dispatchEvent(event);
      return shouldDismissViewerSelectionForMouseEvent(event);
    }
    expect(dismisses(assistantText.parentElement!)).toBe(false);
    expect(dismisses(extractBtn)).toBe(false);
    expect(dismisses(ctxItem)).toBe(false);
    expect(dismisses(dialogText)).toBe(false);
    expect(dismisses(viewerText.parentElement!)).toBe(true);
    expect(dismisses(viewerText.parentElement!, { button: 2 })).toBe(false);
    expect(dismisses(viewerText.parentElement!, { ctrlKey: true })).toBe(false);
  });

  it("dismisses floating Create Extract on clicks outside or into Assistant interactive controls, while protecting the button itself, dialogs, menus, and dictionary popup", () => {
    const { host, viewerText, assistantText, extractBtn, ctxItem, dialogText } = makeDomFixture();
    const composer = document.createElement("textarea");
    const clearBtn = document.createElement("button");
    clearBtn.setAttribute("data-testid", "selection-context-clear");
    const dictPopup = document.createElement("div");
    dictPopup.setAttribute("data-dictionary-popup", "true");
    dictPopup.innerHTML = "<button id='dict-close'>Close</button>";
    const assistantPanel = host.querySelector("[data-assistant-panel='true']")!;
    assistantPanel.appendChild(composer);
    assistantPanel.appendChild(clearBtn);
    host.appendChild(dictPopup);

    function dismisses(target: Node, init?: MouseEventInit) {
      const event = new MouseEvent("mousedown", init);
      target.dispatchEvent(event);
      return shouldDismissFloatingExtractForMouseEvent(event);
    }

    expect(dismisses(viewerText.parentElement!)).toBe(true);
    expect(dismisses(composer)).toBe(true);
    expect(dismisses(clearBtn)).toBe(false);
    expect(dismisses(assistantText.parentElement!)).toBe(false);
    expect(dismisses(extractBtn)).toBe(false);
    expect(dismisses(ctxItem)).toBe(false);
    expect(dismisses(dialogText)).toBe(false);
    expect(dismisses(dictPopup.querySelector("#dict-close")!)).toBe(false);
    expect(dismisses(viewerText.parentElement!, { button: 2 })).toBe(false);
    expect(dismisses(viewerText.parentElement!, { ctrlKey: true })).toBe(false);
  });
});
