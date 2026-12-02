import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CalendarDays } from 'lucide-react';
import { Button, Input } from '../ui';
import styles from './StatisticsPeriodControls.module.css';

export type DateRange = { from: string; to: string };

const presets = [7, 30, 60];
const earliestDate = '1000-01-01';
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export default function StatisticsPeriodControls({ activePreset, range, today, loading, onPreset, onRange }: {
  activePreset: number | null;
  range: DateRange;
  today: string;
  loading: boolean;
  onPreset: (days: number) => void;
  onRange: (range: DateRange) => void;
}) {
  const formId = useId();
  const control = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(range);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!control.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      control.current?.querySelector('button')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  function apply(event: FormEvent) {
    event.preventDefault();
    if (!isDate(draft.from) || !isDate(draft.to)) { setError('Chọn đủ từ ngày và đến ngày hợp lệ.'); return; }
    if (draft.from < earliestDate) { setError('Ngày bắt đầu phải từ năm 1000.'); return; }
    if (draft.from > draft.to) { setError('Từ ngày phải trước hoặc bằng đến ngày.'); return; }
    if (draft.to > today) { setError('Không chọn ngày trong tương lai.'); return; }
    setOpen(false);
    control.current?.querySelector('button')?.focus({ preventScroll: true });
    onRange(draft);
  }

  return <div className={styles.periods} role="group" aria-label="Kỳ thống kê">
    {presets.map(days => <Button key={days} type="button" size="sm" variant={activePreset === days ? 'primary' : 'secondary'}
      aria-pressed={activePreset === days} onClick={() => { setOpen(false); onPreset(days); }}>{days} ngày</Button>)}
    <div ref={control}>
      <Button type="button" size="sm" icon={CalendarDays} variant={activePreset == null ? 'primary' : 'secondary'}
        aria-pressed={activePreset == null} aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? formId : undefined}
        onClick={() => {
          if (!open) { setDraft(range); setError(''); }
          setOpen(value => !value);
        }}>Tùy chọn</Button>
      {open && <form id={formId} className={styles.rangeForm} onSubmit={apply} role="dialog" aria-label="Chọn khoảng thời gian" noValidate>
        <Input label="Từ ngày" type="date" value={draft.from} min={earliestDate} max={draft.to && draft.to < today ? draft.to : today}
          required onChange={event => { setDraft(value => ({ ...value, from: event.target.value })); setError(''); }} />
        <Input label="Đến ngày" type="date" value={draft.to} min={draft.from || earliestDate} max={today}
          required onChange={event => { setDraft(value => ({ ...value, to: event.target.value })); setError(''); }} />
        <Button type="submit" disabled={loading}>Áp dụng</Button>
        {error && <p role="alert" className={styles.filterError}>{error}</p>}
      </form>}
    </div>
  </div>;
}
