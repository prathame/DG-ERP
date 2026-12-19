export type ScanRow = {
  productId: string;
  description: string;
  qty: number;
  packs: number;
  loosePieces: number;
};

/**
 * Mall checkout: a scan adds the product, or raises the quantity when that product is already on the bill.
 */
export function placeScannedProduct<T extends ScanRow>(
  rows: T[],
  productId: string,
  packSize: number,
  createLine: (quantity: number) => T,
): { rows: T[]; index: number; quantity: number; units: number; added: boolean } {
  const ps = packSize > 1 ? packSize : 1;
  const existing = rows.findIndex(r => r.productId === productId);
  if (existing >= 0) {
    const next = rows.map((r, i) => {
      if (i !== existing) return r;
      if (ps > 1) {
        const packs = (Number(r.packs) || 0) + 1;
        const loose = Number(r.loosePieces) || 0;
        return { ...r, packs, loosePieces: loose, qty: packs * ps + loose };
      }
      const qty = (Number(r.qty) || 0) + 1;
      return { ...r, qty };
    });
    const row = next[existing];
    return {
      rows: next,
      index: existing,
      quantity: row.qty,
      units: ps > 1 ? row.packs : row.qty,
      added: false,
    };
  }

  const line = createLine(ps > 1 ? ps : 1);
  const blank = rows.findIndex(r => !r.productId && !r.description.trim());
  if (blank >= 0) {
    const next = rows.map((r, i) => (i === blank ? line : r));
    return { rows: next, index: blank, quantity: line.qty, units: ps > 1 ? line.packs : line.qty, added: true };
  }
  return {
    rows: [...rows, line],
    index: rows.length,
    quantity: line.qty,
    units: ps > 1 ? line.packs : line.qty,
    added: true,
  };
}
