/** Includes unmanaged print previews so a background form never traps their focus. */
export function activeDialog(): HTMLElement | undefined {
  let winner: HTMLElement | undefined;
  let top = -Infinity;
  for (const dialog of document.querySelectorAll<HTMLElement>('[role="dialog"]')) {
    if (!dialog.getClientRects().length || getComputedStyle(dialog).visibility === 'hidden') continue;
    let layer = 0;
    for (let node: HTMLElement | null = dialog; node; node = node.parentElement) {
      const z = Number.parseInt(getComputedStyle(node).zIndex, 10);
      if (Number.isFinite(z)) layer = Math.max(layer, z);
    }
    if (layer >= top) {
      winner = dialog;
      top = layer;
    }
  }
  return winner;
}
