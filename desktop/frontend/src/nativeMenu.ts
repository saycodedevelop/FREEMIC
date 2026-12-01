// WebView2 shows a browser context menu (Back, Refresh, Save as, Print…) on right-click, which does
// not belong in a desktop app. It stays where it helps: editable fields (Cut/Copy/Paste) and
// selected text (Copy). The listener sits on the document in the bubbling phase and only calls
// preventDefault, never stopPropagation: React's own onContextMenu handlers (a channel-card menu,
// for example) run first and can still open their own menu.

/** Whether the browser's own menu is useful for a right-click on `target`. */
export function keepsNativeMenu(target: EventTarget | null, selectedText: string): boolean {
  if (selectedText.trim() !== '') return true;
  return target instanceof Element && target.closest('input, textarea, [contenteditable="true"]') !== null;
}

/** Installs the filter; returns the function that removes it. */
export function filterContextMenu(doc: Document = document): () => void {
  const onContextMenu = (event: MouseEvent) => {
    if (!keepsNativeMenu(event.target, doc.getSelection()?.toString() ?? '')) event.preventDefault();
  };
  doc.addEventListener('contextmenu', onContextMenu);
  return () => doc.removeEventListener('contextmenu', onContextMenu);
}
