import { useEffect, useRef, useState } from 'react';

const getToday = () => {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

const toIsoDate = (date) => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toISOString();
};

export default function StockMovementModal({ item, triggerRef, onClose, onSave }) {
  const [type, setType] = useState('consumption');
  const [quantity, setQuantity] = useState('');
  const [occurredAt, setOccurredAt] = useState(getToday);
  const [orderedAt, setOrderedAt] = useState('');
  const [receivedAt, setReceivedAt] = useState(getToday);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) onClose();
      if (event.key !== 'Tab') return;

      const focusable = dialogRef.current?.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      triggerRef.current?.focus();
    };
  }, [onClose, saving, triggerRef]);

  const submit = async (event) => {
    event.preventDefault();
    const number = Number(quantity);
    if (!Number.isFinite(number) || number <= 0) {
      setError('Enter a quantity greater than zero.');
      return;
    }
    if (type === 'receipt' && (!orderedAt || orderedAt > receivedAt)) {
      setError('Enter an order date on or before the receipt date.');
      return;
    }
    if (type === 'consumption' && !occurredAt) {
      setError('Choose the date the stock was used.');
      return;
    }

    const movement = type === 'receipt'
      ? { type, quantity: number, orderedAt: toIsoDate(orderedAt), receivedAt: toIsoDate(receivedAt) }
      : { type, quantity: number, occurredAt: toIsoDate(occurredAt) };
    setSaving(true);
    setError('');
    try {
      await onSave(movement);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to record stock movement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        className="supplier-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-movement-title"
        ref={dialogRef}
      >
        <div className="supplier-dialog__header">
          <div>
            <p className="eyebrow">Stock movement</p>
            <h2 className="card-title" id="stock-movement-title">Record stock activity</h2>
            <p>{item.name} · Current stock: {item.quantity} {item.unit}</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose} disabled={saving}>×</button>
        </div>
        {error && <p className="status-message status-message--error" role="alert">{error}</p>}
        <form className="supplier-form" onSubmit={submit} noValidate>
          <label className="form-field form-field--wide">
            Activity
            <select value={type} onChange={(event) => setType(event.target.value)} disabled={saving}>
              <option value="consumption">Record stock usage</option>
              <option value="receipt">Receive a delivery</option>
            </select>
          </label>
          <label className="form-field">
            Quantity ({item.unit})
            <input
              type="number"
              min="0.01"
              step="any"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              disabled={saving}
              autoFocus
            />
          </label>
          {type === 'consumption' ? (
            <label className="form-field">
              Date used
              <input type="date" value={occurredAt} max={getToday()} onChange={(event) => setOccurredAt(event.target.value)} disabled={saving} />
            </label>
          ) : (
            <>
              <label className="form-field">
                Date ordered
                <input type="date" value={orderedAt} max={receivedAt || getToday()} onChange={(event) => setOrderedAt(event.target.value)} disabled={saving} required />
              </label>
              <label className="form-field">
                Date received
                <input type="date" value={receivedAt} max={getToday()} onChange={(event) => setReceivedAt(event.target.value)} disabled={saving} required />
              </label>
            </>
          )}
          {type === 'receipt' && (
            <p className="table-footer__source form-field--wide">
              The actual supplier lead time is calculated from these dates.
            </p>
          )}
          <div className="supplier-form__actions form-field--wide">
            <button type="button" className="btn btn--cancel" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving...' : type === 'receipt' ? 'Record delivery' : 'Record usage'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
