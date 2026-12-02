import { ChevronRight, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import styles from './StatisticsAlerts.module.css';

export interface StatisticsAlert {
  id: string;
  title: string;
  count: number;
  unit: string;
  icon: LucideIcon;
  level: 'danger' | 'warning';
  href?: string;
  description?: string;
}

export default function StatisticsAlerts({ label, items, className = '' }: {
  label: string;
  items: StatisticsAlert[];
  className?: string;
}) {
  return <nav className={`${styles.alerts} ${className}`} aria-label={label}>
    {items.map(({ id, title, count, unit, icon: Icon, level, href, description }) => {
      const props = { className: styles.item, 'data-level': count > 0 ? level : undefined, title: description };
      const content = <>
        <Icon className={styles.icon} size={18} aria-hidden="true" />
        <span className={styles.text}>
          <small>{title}</small>
          <strong>{count.toLocaleString('vi-VN')} <em>{unit}</em></strong>
        </span>
        {href && <ChevronRight className={styles.arrow} size={15} aria-hidden="true" />}
      </>;

      if (!href) return <div key={id} {...props}>{content}</div>;
      return href.startsWith('#')
        ? <a key={id} href={href} {...props}>{content}</a>
        : <Link key={id} to={href} {...props}>{content}</Link>;
    })}
  </nav>;
}
