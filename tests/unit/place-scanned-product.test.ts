import { describe, expect, it } from 'vitest';
import { placeScannedProduct, type ScanRow } from '../../src/features/invoices/placeScannedProduct';

function line(partial: Partial<ScanRow> & { productId: string }): ScanRow {
  return {
    description: partial.productId,
    qty: 1,
    packs: 0,
    loosePieces: 0,
    ...partial,
  };
}

describe('placeScannedProduct', () => {
  it('fills a blank row with the scanned product', () => {
    const blank = line({ productId: '', description: '', qty: 1 });
    const result = placeScannedProduct([blank], 'milk', 1, qty =>
      line({ productId: 'milk', description: 'Milk', qty }),
    );
    expect(result.added).toBe(true);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].description).toBe('Milk');
    expect(result.quantity).toBe(1);
  });

  it('adds another line when the bill already has a different item', () => {
    const rice = line({ productId: 'rice', description: 'Rice', qty: 1 });
    const result = placeScannedProduct([rice], 'milk', 1, qty => line({ productId: 'milk', description: 'Milk', qty }));
    expect(result.added).toBe(true);
    expect(result.rows.map(r => r.productId)).toEqual(['rice', 'milk']);
  });

  it('raises quantity when the same barcode is scanned again', () => {
    const milk = line({ productId: 'milk', description: 'Milk', qty: 1 });
    const result = placeScannedProduct([milk], 'milk', 1, () => line({ productId: 'milk', qty: 1 }));
    expect(result.added).toBe(false);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].qty).toBe(2);
    expect(result.units).toBe(2);
  });

  it('counts another pack when the product is sold by the box', () => {
    const boxes = line({ productId: 'soap', description: 'Soap', qty: 12, packs: 1, loosePieces: 2 });
    const result = placeScannedProduct([boxes], 'soap', 12, () => line({ productId: 'soap', qty: 12, packs: 1 }));
    expect(result.added).toBe(false);
    expect(result.rows[0].packs).toBe(2);
    expect(result.rows[0].loosePieces).toBe(2);
    expect(result.rows[0].qty).toBe(26);
    expect(result.units).toBe(2);
  });
});
