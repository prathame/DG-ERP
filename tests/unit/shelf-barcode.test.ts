import { describe, expect, it } from 'vitest';
import { normalizeShelfBarcode } from '../../apps/api/utils/barcode';

describe('normalizeShelfBarcode', () => {
  it('keeps a brand code printed on the pack', () => {
    expect(normalizeShelfBarcode(' 8901234567890 ')).toEqual({ barcode: '8901234567890' });
  });

  it('treats a blank value as no packet barcode', () => {
    expect(normalizeShelfBarcode('   ')).toEqual({ barcode: null });
    expect(normalizeShelfBarcode(undefined)).toEqual({ barcode: null });
  });

  it('rejects a code that is too long to be a packet barcode', () => {
    expect(normalizeShelfBarcode('x'.repeat(65)).error).toBe('Packet barcode is too long');
  });
});
