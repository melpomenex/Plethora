const NON_VIEWER_OVERLAY_SELECTOR =
  "[data-assistant-panel='true'], .context-menu, [role='dialog']";

const ASSISTANT_INTERACTIVE_SELECTOR =
  "textarea, input, select, [contenteditable='true'], [contenteditable=''], [role='textbox'], [role='combobox'], [role='button'], [role='option'], [role='menuitem'], button, a";

function toElement(node: Node | null): Element | null {
  if (!node) return null;
  return node.nodeType === 1 ? (node as Element) : node.parentElement;
}

function isElementLike(target: EventTarget | null): target is Element {
  return Boolean(target && typeof target === "object" && "nodeType" in target && (target as Node).nodeType === 1);
}

/**
 * Returns true when a browser Selection is anchored inside this DocumentViewer's
 * own content surface and not inside `.textLayer`, the Assistant panel, or overlays.
 */
export function isDesktopSelectionInViewerContent(
  selection: Selection | null,
  viewerRoot: Element | null,
): boolean {
  if (!selection) return false;
  const anchorElement = toElement(selection.anchorNode);
  const focusElement = toElement(selection.focusNode);

  if (anchorElement?.closest(".textLayer") || focusElement?.closest(".textLayer")) {
    return false;
  }
  if (
    anchorElement?.closest(NON_VIEWER_OVERLAY_SELECTOR) ||
    focusElement?.closest(NON_VIEWER_OVERLAY_SELECTOR)
  ) {
    return false;
  }
  if (!selection.toString().trim()) {
    return true;
  }
  if (!viewerRoot || !anchorElement || !focusElement) {
    return false;
  }
  return (
    viewerRoot.contains(anchorElement) &&
    viewerRoot.contains(focusElement) &&
    Boolean(anchorElement.closest("[data-document-content='true']")) &&
    Boolean(focusElement.closest("[data-document-content='true']"))
  );
}

/**
 * Returns true when a mobile selection is anchored inside this DocumentViewer's
 * own content surface (`.prose`, `.textLayer`, or `[data-document-content='true']`)
 * and not inside the Assistant panel or overlays.
 */
export function isMobileSelectionInViewerContent(
  selection: Selection | null,
  viewerRoot: Element | null,
): boolean {
  if (!selection || selection.rangeCount === 0 || !selection.toString().trim()) {
    return false;
  }
  const anchorElement = toElement(selection.anchorNode);
  const focusElement = toElement(selection.focusNode);

  if (
    anchorElement?.closest(NON_VIEWER_OVERLAY_SELECTOR) ||
    focusElement?.closest(NON_VIEWER_OVERLAY_SELECTOR)
  ) {
    return false;
  }

  const inViewer = (el: Element | null) =>
    Boolean(
      el &&
      viewerRoot?.contains(el) &&
      (el.closest("[data-document-content='true']") ||
        el.closest(".prose") ||
        el.closest(".textLayer")),
    );

  return inViewer(anchorElement) || inViewer(focusElement);
}

/**
 * Keep selection intact during a context-menu gesture, including Ctrl+click
 * on macOS, or when interacting with controls that can act on the selection.
 */
export function shouldDismissViewerSelectionForMouseEvent(event: MouseEvent): boolean {
  if (event.button !== 0 || event.ctrlKey) return false;
  if (!isElementLike(event.target)) return false;
  return !event.target.closest(
    "[data-extract-button='true'], [role='dialog'], .context-menu, [data-assistant-panel='true']",
  );
}

/**
 * Determine whether a mousedown should dismiss the floating "Create Extract"
 * button. Unlike `shouldDismissViewerSelectionForMouseEvent`, this also
 * dismisses when the user clicks into interactive controls inside the Assistant
 * panel (composer, buttons, slash menu) and works across iframe realms.
 */
export function shouldDismissFloatingExtractForMouseEvent(event: MouseEvent): boolean {
  if (event.button !== 0 || event.ctrlKey) return false;
  if (!isElementLike(event.target)) return false;
  if (
    event.target.closest(
      "[data-extract-button='true'], [role='dialog'], .context-menu, [data-dictionary-popup='true']",
    )
  ) {
    return false;
  }
  const inAssistant = event.target.closest("[data-assistant-panel='true']");
  if (inAssistant) {
    if (event.target.closest("[data-testid='selection-context-clear']")) {
      return false;
    }
    return Boolean(event.target.closest(ASSISTANT_INTERACTIVE_SELECTOR));
  }
  return true;
}
