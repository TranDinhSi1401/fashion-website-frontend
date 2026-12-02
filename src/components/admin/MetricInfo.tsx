import { useId, type ReactNode } from 'react';
import styles from './MetricInfo.module.css';

export default function MetricInfo({ children }: { children: ReactNode }) {
  const id = useId();
  return <span className={styles.wrapper}>
    <button type="button" className={styles.trigger} aria-label="Xem giải thích chỉ số" aria-describedby={id}>i</button>
    <span id={id} role="tooltip" className={styles.tooltip}>{children}</span>
  </span>;
}
