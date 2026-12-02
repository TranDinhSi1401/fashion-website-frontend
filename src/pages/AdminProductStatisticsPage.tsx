import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, ArrowDown, Minus, Package, Layers, RefreshCw, AlertTriangle, ShoppingBag, ChevronRight, ImageOff } from 'lucide-react';
import AdminNav from '../components/admin/AdminNav';
import MetricInfo from '../components/admin/MetricInfo';
import StockAlertsTable from '../components/admin/StockAlertsTable';
import StatisticsPeriodControls from '../components/admin/StatisticsPeriodControls';
import StatisticsAlerts, { type StatisticsAlert } from '../components/admin/StatisticsAlerts';
import { Button, Input } from '../components/ui';
import { dashboardService, type ProductStatistics } from '../services/dashboardService';
import { extractErrorMessage } from '../utils/format';
import styles from './AdminProductStatisticsPage.module.css';

const number = (value: number) => value.toLocaleString('vi-VN');
const ratio = (value: number, total: number) => total ? (value / total * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) : '0';
const todayDate = () => {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('-');
};
const daysBefore = (value: string, days: number) => {
  const result = new Date(value + 'T00:00:00Z'); result.setUTCDate(result.getUTCDate() - days);
  return result.toISOString().slice(0, 10);
};
const productLink = (name: string) => `/admin/products?keyword=${encodeURIComponent(name)}`;

function Trend({ current, previous }: { current: number; previous: number }) {
  const delta = current - previous;
  const Icon = delta > 0 ? ArrowUp : delta < 0 ? ArrowDown : Minus;
  const label = delta === 0 ? 'Không đổi' : `${delta > 0 ? '+' : '−'}${number(Math.abs(delta))}`;
  const percent = previous > 0 ? ` (${ratio(Math.abs(delta), previous)}%)` : delta > 0 ? ' · Mới phát sinh' : '';
  return <span className={`${styles.trend} ${delta > 0 ? styles.positive : delta < 0 ? styles.negative : styles.neutral}`} title={`Kỳ này: ${number(current)} · Kỳ trước: ${number(previous)}`}><Icon size={13} aria-hidden="true" />{label}{delta !== 0 && percent}</span>;
}

type SalesRow = ProductStatistics['insights']['bestSellers'][number];

function rankDirection({ currentRank, previousRank }: SalesRow) {
  if (currentRank == null || previousRank == null || currentRank === previousRank) return undefined;
  return currentRank < previousRank ? 'up' : 'down';
}

function RankMovement({ product }: { product: SalesRow }) {
  const { currentRank, previousRank } = product;
  if (previousRank == null) return <small className={styles.neutral}>Mới vào bảng</small>;
  if (currentRank == null) return null;

  const change = previousRank - currentRank;
  if (change === 0) return <small className={styles.neutral}>Giữ hạng</small>;
  const Icon = change > 0 ? ArrowUp : ArrowDown;
  const explanation = change > 0 ? 'Tăng' : 'Giảm';
  return <small
    className={`${styles.chartMovement} ${change > 0 ? styles.positive : styles.negative}`}
    title={`${explanation} ${number(Math.abs(change))} hạng. Kỳ trước: hạng ${previousRank}. Kỳ này: hạng ${currentRank}.`}
  >
    <Icon size={13} aria-hidden="true" />
    <span className="sr-only">{explanation} </span>
    {number(Math.abs(change))} hạng · từ {previousRank}
  </small>;
}

function BestSellersChart({ products, ascending, hasRankings }: {
  products: SalesRow[];
  ascending: boolean;
  hasRankings: boolean;
}) {
  const rows = products.map((product, index) => ({
    product,
    rank: product.currentRank ?? index + 1,
    units: product.units,
  }));
  const highestUnits = Math.max(...rows.map(row => row.units));
  const average = rows.reduce((sum, row) => sum + row.units, 0) / rows.length;
  const step = Math.max(1, Math.ceil(highestUnits / 4));
  const scaleMax = step * 4;
  const averageLabel = average.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  const averagePosition = `${average / scaleMax * 100}%`;
  if (ascending) rows.reverse();

  return (
    <figure className={styles.salesChart} aria-labelledby="best-sellers-heading">
      <figcaption className={styles.chartLegend}>
        <span><i className={styles.salesBarKey} aria-hidden="true" />Đã giao</span>
        <span><i className={styles.averageKey} aria-hidden="true" />Trung bình Top {rows.length}: <strong>{averageLabel}</strong></span>
        <span className={styles.chartUnit}>Đơn vị: sản phẩm</span>
      </figcaption>
      <div className={styles.chartScroll} tabIndex={0}>
        <div className={styles.chartAxis} aria-hidden="true">
          <div className={styles.chartTicks}>
            {[0, 1, 2, 3, 4].map(index => (
              <span key={index} style={{ left: `${index * 25}%` }}>{number(index * step)}</span>
            ))}
          </div>
        </div>
        <div className={styles.chartBody}>
          <div className={styles.chartOverlay} aria-hidden="true">
            <div className={styles.chartOverlayTrack}>
              <span className={styles.averageMarker} style={{ left: averagePosition }} />
            </div>
          </div>
          <ul className={styles.chartRows} role="list">
            {rows.map(({ product, rank, units }) => (
              <li className={styles.chartRow} key={product.productId}>
                <div className={styles.chartProductCell}>
                  <span className={styles.chartRank} data-top={rank <= 3 ? rank : undefined}><span className="sr-only">Hạng </span>{number(rank)}</span>
                  <div className={styles.chartProductInfo}>
                    <Link className={styles.chartProduct} to={productLink(product.productName)}>{product.productName}</Link>
                    {hasRankings && <RankMovement product={product} />}
                  </div>
                </div>
                <div className={styles.chartBars} aria-hidden="true">
                  <div className={styles.salesBar} style={{ width: `${units / scaleMax * 100}%` }} />
                </div>
                <strong className={styles.chartValue} data-movement={hasRankings ? rankDirection(product) : undefined}>{number(units)}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}

export default function AdminProductStatisticsPage() {
  const [data, setData] = useState<ProductStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [days, setDays] = useState(30);
  const [appliedRange, setAppliedRange] = useState<{ from: string; to: string } | null>(null);
  const [topLimit, setTopLimit] = useState(5);
  const [ascending, setAscending] = useState(false);
  const [draftTop, setDraftTop] = useState('5');
  const [topError, setTopError] = useState('');
  const today = todayDate();

  useEffect(() => {
    const controller = new AbortController();
    const range = appliedRange ?? { from: daysBefore(today, days - 1), to: today };
    dashboardService.getProductStatistics(controller.signal, days, { topLimit, ...range }).then(result => {
      if (!controller.signal.aborted) {
        if (!result.insights) throw new Error('Backend cần cập nhật để tải thống kê so sánh.');
        setData(result);
      }
    }).catch(reason => {
      if (!controller.signal.aborted) setError(extractErrorMessage(reason, 'Không tải được thống kê sản phẩm. Vui lòng thử lại.'));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reload, days, topLimit, appliedRange, today]);

  const refresh = () => { setLoading(true); setError(''); setReload(v => v + 1); };
  const changePeriod = (value: number) => {
    if (value !== days || appliedRange) {
      setLoading(true); setError(''); setDays(value); setAppliedRange(null);
    }
  };
  const applyRange = (range: { from: string; to: string }) => {
    if (appliedRange?.from !== range.from || appliedRange?.to !== range.to) {
      setLoading(true); setError(''); setAppliedRange(range);
    }
  };
  const applyTop = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(draftTop);
    if (!/^\d+$/.test(draftTop) || !Number.isInteger(value) || value < 1 || value > 100) { setTopError('Nhập số nguyên từ 1 đến 100.'); return; }
    setTopError(''); setDraftTop(String(value));
    if (value !== topLimit) { setLoading(true); setError(''); setTopLimit(value); }
  };
  const insight = data?.insights;
  const hasRankings = Array.isArray(insight?.previousBestSellers);
  const salesRows = insight?.bestSellers;
  const alerts: StatisticsAlert[] = data && insight ? [
    { id: 'out-of-stock', title: 'Sản phẩm hết hàng', count: data.outOfStockProducts, unit: 'sản phẩm',
      icon: Package, level: 'danger', href: '/admin/products?isActive=true&inStock=false' },
    { id: 'low-stock', title: 'Biến thể tồn thấp', count: data.lowStockVariants, unit: 'biến thể',
      icon: AlertTriangle, level: 'warning', href: '#stock-alerts', description: `Còn tối đa ${data.lowStockThreshold} đơn vị mỗi biến thể` },
    { id: 'missing-variants', title: 'Thiếu biến thể đang bán', count: insight.productsWithoutVariants, unit: 'sản phẩm',
      icon: Layers, level: 'warning', href: '/admin/products?isActive=true', description: 'Xem danh sách sản phẩm đang bật' },
    { id: 'missing-images', title: 'Thiếu ảnh sản phẩm', count: insight.productsMissingImages, unit: 'sản phẩm',
      icon: ImageOff, level: 'warning', href: '/admin/products?isActive=true', description: 'Xem danh sách sản phẩm đang bật' },
  ] : [];

  return <div className={`${styles.page} container py-4 sm:py-5`}>
    <AdminNav compact title="Thống kê sản phẩm"
      actions={<div className={styles.headerActions}>
        <StatisticsPeriodControls activePreset={appliedRange ? null : days}
          range={appliedRange ?? { from: daysBefore(today, days - 1), to: today }} today={today}
          loading={loading} onPreset={changePeriod} onRange={applyRange} />
        <Button variant="outline" size="sm" icon={RefreshCw} disabled={loading} onClick={refresh}>Làm mới</Button>
      </div>} />
    <section aria-label="Tổng quan sản phẩm" aria-busy={loading} className={styles.dashboard}>

      {loading && <p role="status" className={styles.message}>Đang tổng hợp số liệu...</p>}
      {error && <div role="alert" className={styles.error}>{error} <button onClick={refresh}>Thử lại</button></div>}
      {!loading && !error && data && insight && <>
        <div className={styles.cards}>
          <article className={`${styles.card} ${styles.featured}`}>
            <div className={styles.cardLabel}><span>Danh mục hiện tại</span><MetricInfo>{number(data.activeProducts)} đang bật · {number(data.inactiveProducts)} đang ẩn · {ratio(data.activeProducts, data.totalProducts)}% sản phẩm đang bật</MetricInfo></div>
            <div className={styles.metricLine}><strong className={styles.metricValue}>{number(data.totalProducts)}</strong></div>
          </article>
          <article className={styles.card}>
            <div className={styles.cardLabel}><span>Sản phẩm tạo mới</span><MetricInfo>Trong khoảng ngày đã chọn · Kỳ trước: {number(insight.previousNewProducts)}</MetricInfo></div>
            <div className={styles.metricLine}>
              <strong className={styles.metricValue}>{number(insight.newProducts)}</strong>
              <Trend current={insight.newProducts} previous={insight.previousNewProducts} />
            </div>
          </article>
          <article className={styles.card}>
            <div className={styles.cardLabel}><span>Số lượng đã giao</span><MetricInfo>Đơn vị sản phẩm giao thành công · Kỳ trước: {number(insight.previousDeliveredUnits)}</MetricInfo></div>
            <div className={styles.metricLine}>
              <strong className={styles.metricValue}>{number(insight.deliveredUnits)}</strong>
              <Trend current={insight.deliveredUnits} previous={insight.previousDeliveredUnits} />
            </div>
          </article>
          <article className={styles.card}>
            <div className={styles.cardLabel}><span>Tồn kho hiện tại</span><MetricInfo>Đơn vị ở các biến thể đang bật · <Link className={styles.hiddenStockLink} to="/admin/products?isActive=false">{number(insight.hiddenStock)} đơn vị ở sản phẩm đang ẩn</Link></MetricInfo></div>
            <div className={styles.metricLine}><strong className={styles.metricValue}>{number(data.totalStock)}</strong></div>
          </article>
        </div>

        <StatisticsAlerts label="Cảnh báo sản phẩm" items={alerts} />

        <section className={styles.panel} aria-labelledby="best-sellers-heading">
          <div className={styles.panelHeading}>
            <div><h3 id="best-sellers-heading">Sản phẩm bán chạy</h3><p>Theo số lượng đã giao trong khoảng ngày đã chọn.</p></div>
            <div className={styles.salesControls}>
              <Button type="button" variant="outline" size="sm" icon={ascending ? ArrowUp : ArrowDown}
                aria-label={ascending ? 'Đổi thứ tự, đang tăng dần' : 'Đổi thứ tự, đang giảm dần'}
                onClick={() => setAscending(value => !value)}>{ascending ? 'Tăng dần' : 'Giảm dần'}</Button>
              <form className={styles.topForm} onSubmit={applyTop} noValidate>
                <label className={styles.topLabel} htmlFor="dashboard-top-limit">Top</label>
                <Input id="dashboard-top-limit" className={styles.topField} type="number" aria-label="Số sản phẩm dẫn đầu"
                  min="1" max="100" step="1" required value={draftTop}
                  onChange={event => { setDraftTop(event.target.value); setTopError(''); }} error={topError} />
                <Button type="submit" size="sm" disabled={loading}>Xem</Button>
              </form>
            </div>
          </div>
          {!hasRankings && <p className={styles.rankNotice}>Cần cập nhật backend để hiển thị biến động thứ hạng.</p>}
          {salesRows?.length ? (
            <BestSellersChart products={salesRows} ascending={ascending} hasRankings={hasRankings} />
          ) : (
            <div className={styles.salesEmpty}>
              <ShoppingBag size={22} aria-hidden="true" />
              <div><p>Chưa có sản phẩm giao thành công trong khoảng ngày đã chọn.</p><small>Thử chọn khoảng thời gian dài hơn.</small></div>
            </div>
          )}
          <details className={styles.salesNote}><summary>Cách tính số lượng bán</summary><p>Theo ngày giao thực tế; không tính đơn hủy hoặc đã chuyển sang trạng thái trả hàng. Số lượng chưa trừ trả từng phần.</p></details>
        </section>

        <StockAlertsTable threshold={data.lowStockThreshold} />
        <details className={styles.methodology}><summary>Cách đọc các chỉ số</summary><p>Mũi tên và màu xanh/đỏ chỉ mức tăng/giảm của số sản phẩm tạo mới hoặc số lượng đã giao so với kỳ có cùng độ dài ngay trước đó. Kỳ trước bằng 0 được ghi “Mới phát sinh”, không tính phần trăm tăng trưởng.</p><p>Danh mục, ảnh và tồn kho là ảnh chụp hiện tại, không thay đổi theo kỳ. Không tính sản phẩm đã xóa hoặc biến thể đã tắt trong tồn kho; số lượng đã giao vẫn giữ lịch sử sản phẩm đã xóa. Sản phẩm tạo mới chỉ tính các sản phẩm còn trong danh mục. Biến thể sắp hết chỉ xét sản phẩm đang bật.</p><p>Hai kỳ so sánh có cùng độ dài thực tế: {new Date(insight.previousPeriodStart).toLocaleString('vi-VN')} → {new Date(insight.periodStart).toLocaleString('vi-VN')} → {new Date(insight.periodEnd).toLocaleString('vi-VN')}. Khoảng tự chọn tính cả ngày kết thúc; nếu chọn hôm nay chỉ tính đến lúc cập nhật và kỳ trước có cùng độ dài đã trôi qua. Chưa có lịch sử tồn kho để tính tăng/giảm hoặc dự báo ngày hết hàng.</p></details>
      </>}
    </section>
  </div>;
}
