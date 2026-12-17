import { useEffect, useRef, useState } from 'react';
import { localDateString } from '../utils/dateUtils.js';

function initialValues(fields, record) {
  return Object.fromEntries(fields.map((field) => [
    field.name,
    record?.[field.name] ?? field.defaultValue ?? (field.type === 'date' && field.required ? localDateString() : field.type === 'number' && field.required ? '0' : ''),
  ]));
}

export default function RecordDialog({ config, record, onClose, onSave }) {
  const [values, setValues] = useState(() => initialValues(config.fields, record));
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const focusable = () => [...dialog.querySelectorAll('input:not([type="hidden"]), select, textarea, button:not([disabled])')];
    dialog.querySelector('form input:not([type="hidden"]), form select, form textarea')?.focus();
    function closeOnEscape(event) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const elements = focusable();
        if (!elements.length) return;
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  async function submit(event) {
    event.preventDefault();
    const normalized = { ...values };
    for (const field of config.fields) {
      const value = normalized[field.name]?.trim?.() ?? normalized[field.name];
      normalized[field.name] = value;
      if (field.required && !value) {
        setFormError(`${field.label} is required.`);
        return;
      }
      if (field.type === 'url' && value) {
        try {
          const parsed = new URL(value);
          if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
        } catch {
          setFormError(`${field.label} must be a valid http or https URL.`);
          return;
        }
      }
      if (field.type === 'number' && (Number(value) < field.min || Number(value) > field.max)) {
        setFormError(`${field.label} must be between ${field.min} and ${field.max}.`);
        return;
      }
      if (field.type === 'number') {
        if (value === '' && !field.required) {
          normalized[field.name] = null;
        } else {
          const number = Number(value);
          if (field.step && Math.abs(number / field.step - Math.round(number / field.step)) > 1e-8) {
            setFormError(`${field.label} may have at most two decimal places.`);
            return;
          }
          normalized[field.name] = number;
        }
      }
      if (field.name === 'stipendCurrency' && value) {
        if (!/^[A-Za-z]{3}$/.test(value)) {
          setFormError('Currency code must be a three-letter code such as USD.');
          return;
        }
        normalized[field.name] = value.toUpperCase();
      }
    }
    if (normalized.stipendAmount !== undefined && normalized.stipendAmount !== null && !normalized.stipendCurrency) {
      setFormError('Enter a three-letter currency code for the stipend amount.');
      return;
    }
    if ((normalized.stipendAmount === undefined || normalized.stipendAmount === null) && normalized.stipendCurrency) {
      setFormError('Enter a stipend amount or clear the currency code.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await onSave({
        ...normalized,
        ...(config.fields.some((field) => field.name === 'progress') ? { progress: Number(normalized.progress) } : {}),
      });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The record could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section aria-labelledby="dialog-title" aria-modal="true" className="record-dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">{config.title}</p>
            <h2 id="dialog-title">{record ? 'Edit record' : config.addLabel}</h2>
          </div>
          <button aria-label="Close dialog" className="icon-button" disabled={saving} onClick={onClose} type="button">×</button>
        </div>
        <form className="record-form" onSubmit={submit}>
          <div className="form-grid">
            {config.fields.map((field) => (
              <label className={`form-field${field.wide ? ' is-wide' : ''}`} key={field.name}>
                <span>{field.label}{field.required && <span className="required-mark"> *</span>}</span>
                {field.type === 'textarea' ? (
                  <textarea name={field.name} onChange={(event) => setValues({ ...values, [field.name]: event.target.value })} rows="3" value={values[field.name]} />
                ) : field.type === 'select' ? (
                  <select name={field.name} onChange={(event) => setValues({ ...values, [field.name]: event.target.value })} value={values[field.name]}>
                    <option value="">Select {field.label.toLowerCase()}</option>
                    {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                ) : (
                  <input
                    max={field.max}
                    maxLength={field.maxLength}
                    min={field.min}
                    name={field.name}
                    onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                    placeholder={field.placeholder}
                    required={field.required}
                    step={field.step}
                    type={field.type ?? 'text'}
                    value={values[field.name]}
                  />
                )}
              </label>
            ))}
          </div>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <div className="dialog-actions">
            <button className="button button-secondary" disabled={saving} onClick={onClose} type="button">Cancel</button>
            <button className="button button-primary" disabled={saving} type="submit">
              {saving ? 'Saving…' : record ? 'Save changes' : 'Add record'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}