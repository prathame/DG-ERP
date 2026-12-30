import { useId } from 'react';

/** Presentation only: preserves the existing editable GST profile values and presets. */
export function BusinessTaxFields({
  value,
  onChange,
  labels,
}: {
  value: { gstNumber?: string; defaultGstRate: number };
  onChange: (patch: { gstNumber?: string; defaultGstRate?: number }) => void;
  labels: { number: string; rate: string; hint: string };
}) {
  const id = useId();
  return (
    <div className="identity-tax-fields record-editor-grid">
      <label className="business-field" htmlFor={`${id}-gst`}>
        {labels.number}
        <input
          id={`${id}-gst`}
          value={value.gstNumber ?? ''}
          maxLength={15}
          placeholder="e.g. 27AABCU9603R1ZM"
          onChange={e => onChange({ gstNumber: e.target.value })}
        />
      </label>
      <fieldset className="identity-rate-options">
        <legend>{labels.rate}</legend>
        <div className="communications-actions">
          {[0, 5, 18, 40, 12, 28].map(rate => (
            <button
              type="button"
              key={rate}
              aria-pressed={value.defaultGstRate === rate}
              title={rate === 12 || rate === 28 ? 'Legacy slab (still selectable)' : undefined}
              onClick={() => onChange({ defaultGstRate: rate })}
            >
              {rate}%
            </button>
          ))}
        </div>
        <label className="business-field" htmlFor={`${id}-rate`}>
          Custom GST rate
          <input
            id={`${id}-rate`}
            type="number"
            min={0}
            max={100}
            value={value.defaultGstRate}
            onChange={e => onChange({ defaultGstRate: e.target.value === '' ? 0 : Number(e.target.value) })}
          />
        </label>
        <p className="communications-help">{labels.hint}</p>
      </fieldset>
    </div>
  );
}
