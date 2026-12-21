import { useId, type FormEvent, type HTMLInputTypeAttribute } from 'react';
import { AppModal } from '../../../components/ui/AppModal';

type Field<T> = {
  key: keyof T & string;
  label: string;
  type?: HTMLInputTypeAttribute;
  required?: boolean;
  min?: number;
  step?: string;
  readOnly?: boolean;
  options?: { value: string; label: string }[];
};
export function RecordEditorDialog<T extends Record<string, string>>(p: {
  title: string;
  submitLabel?: string;
  zIndex?: number;
  subtitle: string;
  values: T;
  fields: Field<T>[];
  saving: boolean;
  onChange: (key: keyof T, value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}) {
  const id = useId();
  const close = () => {
    if (!p.saving) p.onClose();
  };
  return (
    <AppModal
      title={p.title}
      subtitle={p.subtitle}
      size="lg"
      zIndex={p.zIndex ?? 100}
      onClose={close}
      closeDisabled={p.saving}
      className="record-editor"
      footer={
        <div className="business-actions record-editor-actions">
          <button type="button" onClick={close} disabled={p.saving}>
            Cancel
          </button>
          <button type="submit" form={id} disabled={p.saving} className="business-primary">
            {p.saving ? 'Saving…' : p.submitLabel || 'Save'}
          </button>
        </div>
      }
    >
      <form id={id} onSubmit={p.onSubmit}>
        <fieldset disabled={p.saving} className="record-editor-grid">
          {p.fields.map(field => (
            <div className="business-field" key={field.key}>
              <label htmlFor={`${id}-${field.key}`}>{field.label}</label>
              {field.options ? (
                <select
                  id={`${id}-${field.key}`}
                  required={field.required}
                  value={p.values[field.key]}
                  onChange={event => p.onChange(field.key, event.target.value)}
                >
                  {field.options.map(option => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={`${id}-${field.key}`}
                  type={field.type || 'text'}
                  required={field.required}
                  min={field.min}
                  step={field.step}
                  readOnly={field.readOnly}
                  value={p.values[field.key]}
                  onChange={event => p.onChange(field.key, event.target.value)}
                />
              )}
            </div>
          ))}
        </fieldset>
      </form>
    </AppModal>
  );
}
