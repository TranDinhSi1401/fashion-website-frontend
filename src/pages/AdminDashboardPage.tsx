import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRealtimeRefresh } from '../ws/useRealtimeRefresh';
import { Link } from 'react-router-dom';
import { type LucideIcon, RefreshCw, ShoppingCart, CircleDollarSign, RotateCcw, Package, Clock3, ChevronRight, CheckCircle2, ArrowUp, ArrowDown, Minus, AlertTriangle } from 'lucide-react';
import AdminNav from '../components/admin/AdminNav';
import MetricInfo from '../components/admin/MetricInfo';
import StatisticsPeriodControls, { type DateRange } from '../components/admin/StatisticsPeriodControls';
import StockAlertsTable from '../components/admin/StockAlertsTable';
import { Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { dashboardService, type ProductStatistics } from '../services/dashboardService';
import { returnStatisticsService } from '../services/returnStatisticsService';
import {
  orderService,
  type OrderOverviewStatistics,
  type RevenueStatistics,
  type NetRevenueStatistics,
  type OrderStatusStatistics,
  type PaymentStatistics,
  type AverageOrderValueStatistics,
} from '../services/orderService';
import type { ReturnOverviewStatistics } from '../types/returnStatistics';
import { extractErrorMessage, formatCurrencyVND } from '../utils/format';
import styles from './AdminDashboardPage.module.css';
import productDashboardStyles from './AdminProductStatisticsPage.module.css';

type Period = 'day' | 'month' | 'year';

const todayDate = () => {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('-');
};
const daysBefore = (value: string, days: number) => {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};
const previousRange = (range: DateRange): DateRange | null => {
  const days = (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000 + 1;
  const from = daysBefore(range.from, days);
  return from < '1000-01-01' ? null : { from, to: daysBefore(range.from, 1) };
};
const number = (value: number) => value.toLocaleString('vi-VN');
const percentage = (value: number) =>
  value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const formatCompactCurrency = (value: number) => {
  const units = [
    { threshold: 1_000_000_000, suffix: ' tỷ' },
    { threshold: 1_000_000, suffix: ' tr' },
    { threshold: 1_000, suffix: 'K' },
  ];
  const unit = units.find(({ threshold }) => Math.abs(value) >= threshold);
  if (!unit) return number(value);

  const formatted = (value / unit.threshold).toLocaleString('en-US', {
    maximumFractionDigits: 1,
  });
  return `${formatted}${unit.suffix}`;
};

function OrderMetric({ title, value, previous, description, featured, money, highlight }: {
  title: string;
  icon: LucideIcon;
  value: number;
  previous?: number;
  description: string;
  featured?: boolean;
  money?: boolean;
  highlight?: boolean;
}) {
  const format = money ? formatCurrencyVND : number;
  const delta = previous === undefined ? 0 : value - previous;
  const IconChange = delta > 0 ? ArrowUp : delta < 0 ? ArrowDown : Minus;
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : undefined;
  const tone = delta > 0 ? styles.comparisonGood : delta < 0 ? styles.comparisonBad : styles.comparisonNeutral;
  const change = delta === 0 ? 'Không đổi' : previous
    ? `${delta > 0 ? '+' : '−'}${percentage(Math.abs(delta / previous) * 100)}%`
    : `${delta > 0 ? '+' : '−'}${format(Math.abs(delta))} · Mới phát sinh`;

  return <article className={`${styles.card} ${featured ? styles.featured : ''}`}>
    <div className={styles.cardLabel}><span>{title}</span><MetricInfo>{description}{previous !== undefined && <> · Kỳ trước: {format(previous)}</>}</MetricInfo></div>
    <div className={styles.metricLine} data-trend={highlight ? direction : undefined}>
      <strong className={`${styles.metricValue} ${money ? styles.currencyValue : ''}`}>{format(value)}</strong>
      {previous !== undefined && <span className={`${styles.comparison} ${tone}`}
        title={`Kỳ này: ${format(value)} · Kỳ trước: ${format(previous)}`}>
        <IconChange size={13} aria-hidden="true" />{change}
      </span>}
    </div>
  </article>;
}

const statusLabels: Record<keyof OrderStatusStatistics['counts'], string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PROCESSING: 'Đang xử lý',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
  RETURNED: 'Đã trả',
};

const statusColors: Record<keyof OrderStatusStatistics['counts'], string> = {
  PENDING_PAYMENT: '#d49a43', PROCESSING: '#b59a24', SHIPPING: '#4d83b5',
  DELIVERED: '#168c5b', CANCELLED: '#ca5a59', RETURNED: '#896cb0',
};

function OrderStatusChart({ status }: { status: OrderStatusStatistics }) {
  const entries = (Object.keys(statusLabels) as Array<keyof typeof statusLabels>).map(key => ({
    key, label: statusLabels[key], color: statusColors[key], count: status.counts[key] ?? 0,
  }));
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  let position = 0;
  const segments = entries.filter(entry => entry.count > 0).map(entry => {
    const start = position;
    position += entry.count / total * 100;
    return `${entry.color} ${start}% ${position}%`;
  });
  return <div className={styles.statusChart}>
    <div className={styles.statusPie} role="img"
      aria-label={total ? `Tỷ lệ đơn hàng theo trạng thái. ${entries.map(entry => `${entry.label}: ${number(entry.count)} đơn`).join(', ')}` : 'Chưa có đơn hàng trong kỳ'}
      style={{ background: total ? `conic-gradient(${segments.join(', ')})` : 'var(--bg-surface)' }}>
      <div className={styles.statusPieCenter}><strong>{number(total)}</strong><span>đơn hàng</span></div>
    </div>
    <ul className={styles.statusLegend}>
      {entries.map(entry => <li key={entry.key}>
        <span className={styles.statusLegendLabel}><i style={{ backgroundColor: entry.color }} aria-hidden="true" />{entry.label}</span>
        <strong>{number(entry.count)}</strong>
      </li>)}
    </ul>
  </div>;
}

export default function AdminDashboardPage({ dashboard = false }: { dashboard?: boolean }) {
  const { isAdmin } = useAuth();
  const today = todayDate();
  const [appliedRange, setAppliedRange] = useState<DateRange>(() => ({ from: daysBefore(today, 29), to: today }));
  const [activePreset, setActivePreset] = useState<number | null>(30);
  const [period, setPeriod] = useState<Period>('day');
  const [overview, setOverview] = useState<OrderOverviewStatistics | null>(null);
  const [revenue, setRevenue] = useState<RevenueStatistics | null>(null);
  const [netRevenue, setNetRevenue] = useState<NetRevenueStatistics | null>(null);
  const [previousOverview, setPreviousOverview] = useState<OrderOverviewStatistics | null>(null);
  const [previousRevenue, setPreviousRevenue] = useState<RevenueStatistics | null>(null);
  const [previousNetRevenue, setPreviousNetRevenue] = useState<NetRevenueStatistics | null>(null);
  const [previousAverage, setPreviousAverage] = useState<AverageOrderValueStatistics | null>(null);
  const [status, setStatus] = useState<OrderStatusStatistics | null>(null);
  const [payment, setPayment] = useState<PaymentStatistics | null>(null);
  const [average, setAverage] = useState<AverageOrderValueStatistics | null>(null);
  const [returnOverview, setReturnOverview] = useState<ReturnOverviewStatistics | null>(null);
  const [productStatistics, setProductStatistics] = useState<ProductStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [chartElement, setChartElement] = useState<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState(840);

  useEffect(() => {
    if (!chartElement) return;
    const observer = new ResizeObserver(([entry]) => setChartWidth(Math.max(700, Math.floor(entry.contentRect.width))));
    observer.observe(chartElement);
    return () => observer.disconnect();
  }, [chartElement]);

  useRealtimeRefresh(
    [
      '/topic/admin/orders',
      '/topic/admin/users',
      '/topic/catalog/products',
      '/topic/catalog/promotions',
      '/topic/admin/returns',
    ],
    useCallback(() => setReload((r) => r + 1), [])
  );
  const comparisonRange = useMemo(() => previousRange(appliedRange), [appliedRange]);

  useEffect(() => {
    const controller = new AbortController();

    const loadStatistics = async () => {
      try {
        const [overviewData, paymentData, previousOverviewData, returnOverviewData, productStatisticsData] = await Promise.all([
          orderService.getOrderOverviewStatistics(appliedRange, controller.signal),
          orderService.getPaymentStatistics(appliedRange, controller.signal),
          comparisonRange ? orderService.getOrderOverviewStatistics(comparisonRange, controller.signal) : null,
          dashboard && !isAdmin ? returnStatisticsService.getOverview(appliedRange, controller.signal) : null,
          dashboard ? dashboardService.getProductStatistics(controller.signal, 30, { topLimit: 5, ...appliedRange }) : Promise.resolve(null),
        ]);
        if (controller.signal.aborted) return;
        setOverview(overviewData);
        setPreviousOverview(previousOverviewData);
        setPayment(paymentData);
        setReturnOverview(returnOverviewData);
        setProductStatistics(productStatisticsData);

        if (isAdmin) {
          const [revenueData, netRevenueData, statusData, averageData, previousRevenueData, previousNetRevenueData, previousAverageData] = await Promise.all([
            orderService.getOrderRevenueStatistics(period, appliedRange, controller.signal),
            orderService.getOrderNetRevenueStatistics(period, appliedRange, controller.signal),
            orderService.getOrderStatusStatistics(appliedRange, controller.signal),
            dashboard ? null : orderService.getAverageOrderValueStatistics(appliedRange, controller.signal),
            comparisonRange ? orderService.getOrderRevenueStatistics('year', comparisonRange, controller.signal) : null,
            comparisonRange ? orderService.getOrderNetRevenueStatistics('year', comparisonRange, controller.signal) : null,
            !dashboard && comparisonRange ? orderService.getAverageOrderValueStatistics(comparisonRange, controller.signal) : null,
          ]);
          if (controller.signal.aborted) return;
          setRevenue(revenueData);
          setNetRevenue(netRevenueData);
          setStatus(statusData);
          setAverage(averageData);
          setPreviousAverage(previousAverageData);
          setPreviousRevenue(previousRevenueData);
          setPreviousNetRevenue(previousNetRevenueData);
        } else {
          const statuses: Array<keyof OrderStatusStatistics['counts']> = ['PENDING_PAYMENT', 'PROCESSING', 'SHIPPING', 'DELIVERED', 'CANCELLED', 'RETURNED'];
          const entries = await Promise.all(statuses.map(async orderStatus => {
            const response = await orderService.searchOrders({ order_status: orderStatus, page: 0 });
            return [orderStatus, response.data?.page?.totalElements ?? 0] as const;
          }));
          if (controller.signal.aborted) return;
          const counts: OrderStatusStatistics['counts'] = {
            PENDING_PAYMENT: 0,
            PROCESSING: 0,
            SHIPPING: 0,
            DELIVERED: 0,
            CANCELLED: 0,
            RETURNED: 0,
          };
          entries.forEach(([orderStatus, count]) => { counts[orderStatus] = count; });
          setStatus({ totalOrders: entries.reduce((total, [, count]) => total + count, 0), counts });
          setRevenue(null);
          setNetRevenue(null);
          setAverage(null);
          setPreviousAverage(null);
          setPreviousRevenue(null);
          setPreviousNetRevenue(null);
        }
      } catch (reason) {
        if (!controller.signal.aborted) setError(extractErrorMessage(reason, 'Không tải được thống kê đơn hàng.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadStatistics();
    return () => controller.abort();
  }, [appliedRange, period, reload, isAdmin, dashboard, comparisonRange]);

  function changeRange(range: DateRange, preset: number | null) {
    setActivePreset(preset);
    setError('');
    if (range.from !== appliedRange.from || range.to !== appliedRange.to) {
      setLoading(true);
      setAppliedRange(range);
    }
  }

  const chart = useMemo(() => {
    const points = (revenue?.points ?? []).map(point => ({
      ...point,
      netRevenue: netRevenue?.points.find(netPoint => netPoint.label === point.label)?.netRevenue ?? 0,
    }));
    const max = Math.max(...points.flatMap(point => [point.revenue, point.netRevenue]), 1);
    const width = chartWidth;
    const height = 220;
    const padX = 72;
    const padRight = 16;
    const padY = 16;
    const bottom = height - 34;
    const plotHeight = bottom - padY;
    const groupWidth = points.length ? (width - padX - padRight) / points.length : 0;
    const barWidth = Math.min(20, groupWidth * 0.36);
    const barGap = Math.min(4, groupWidth * 0.08);
    const axisTicks = Array.from({ length: 5 }, (_, index) => ({
      value: max * (1 - index / 4),
      y: padY + index * (plotHeight / 4),
    }));
    const barGroups = points.map((point, index) => {
      const center = padX + groupWidth * (index + 0.5);
      const grossHeight = (point.revenue / max) * plotHeight;
      const netHeight = (point.netRevenue / max) * plotHeight;
      return {
        center,
        gross: { x: center - barWidth - barGap / 2, y: bottom - grossHeight, height: grossHeight },
        net: { x: center + barGap / 2, y: bottom - netHeight, height: netHeight },
      };
    });
    return { points, barGroups, barWidth, width, height, axisTicks, padX, padRight };
  }, [revenue, netRevenue, chartWidth]);

  const paymentMethodKeys = Object.keys(payment?.paymentMethods ?? {});

  return (
    <div className={`${styles.page} container py-4 sm:py-5`}>
      <AdminNav
        compact
        title={dashboard ? 'Dashboard' : 'Thống kê đơn hàng'}
        actions={<div className={styles.headerActions}>
          <StatisticsPeriodControls activePreset={activePreset} range={appliedRange}
            today={today} loading={loading}
            onPreset={days => changeRange({ from: daysBefore(today, days - 1), to: today }, days)}
            onRange={range => changeRange(range, null)} />
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={() => { setError(''); setLoading(true); setReload(value => value + 1); }}>Làm mới</Button>
        </div>}
      />

      {loading && <p role="status" className={styles.message}>Đang tổng hợp số liệu đơn hàng...</p>}
      {error && <div role="alert" className={styles.error}>{error}</div>}

      {!loading && !error && overview && (
        <>
          <section className={`${styles.cards} ${!isAdmin ? styles.staffCards : ''} ${dashboard ? styles.dashboardCards : ''}`} aria-label="Tổng quan đơn hàng">
            <OrderMetric title="Tổng đơn hàng" icon={ShoppingCart} value={overview.totalOrders}
              previous={previousOverview?.totalOrders} featured highlight={!dashboard}
              description="Trong khoảng thời gian đang xem" />
            {isAdmin && revenue && netRevenue && <>
              <OrderMetric title="Tổng giá trị hóa đơn" icon={CircleDollarSign} value={revenue.totalRevenue}
                previous={previousRevenue?.totalRevenue} money highlight={!dashboard}
                description="Mọi hóa đơn tạo trong kỳ" />
              <OrderMetric title="Doanh thu thực nhận" icon={CircleDollarSign} value={netRevenue.netRevenue}
                previous={previousNetRevenue?.netRevenue} money highlight={!dashboard}
                description="Đã trừ các khoản hoàn thành công" />
            </>}
            {dashboard && !isAdmin && <>
              <article className={`${styles.card} ${styles.staffSuccessCard}`}><div className={styles.cardLabel}><span>Đơn hoàn thành</span><MetricInfo>Đơn đã giao thành công</MetricInfo></div><strong>{number(overview.completedOrders)}</strong></article>
              <Link
                to="/admin/orders"
                className={`${styles.card} ${styles.staffWarningCard} ${styles.cardLink}`}
                aria-label="Xem các đơn hàng đang xử lý hoặc giao"
              >
                <div className={styles.cardLabel}><span>Đang xử lý / giao</span><span title="Đơn đang xử lý hoặc giao"><Clock3 size={18} /></span></div>
                <strong>{number(overview.processingOrders)}</strong>
              </Link>
              <article className={`${styles.card} ${styles.staffErrorCard}`}><div className={styles.cardLabel}><span>Đơn đã hủy</span><MetricInfo>Đơn hàng đã hủy</MetricInfo></div><strong>{number(overview.cancelledOrders)}</strong></article>
            </>}
            {!dashboard && isAdmin && <OrderMetric title="Giá trị đơn trung bình" icon={CircleDollarSign}
              value={average?.averageOrderValue ?? 0} previous={previousAverage?.averageOrderValue}
              description={`${number(average?.eligibleOrders ?? 0)} đơn đủ điều kiện`} money highlight />}
            {dashboard && productStatistics && <OrderMetric title="Tồn kho hiện tại" icon={Package}
              value={productStatistics.totalStock} description="Đơn vị ở các biến thể đang bật" />}
            {dashboard && !isAdmin && returnOverview && (
              <Link
                to="/admin/returns"
                className={`${styles.card} ${styles.staffWarningCard} ${styles.cardLink}`}
                aria-label="Xem danh sách yêu cầu đổi trả"
              >
                <div className={styles.cardLabel}><span>Tổng yêu cầu trả</span><span title="Phiếu trả phát sinh trong kỳ"><RotateCcw size={18} /></span></div>
                <strong>{number(returnOverview.totalReturnRequests)}</strong>
              </Link>
            )}
          </section>

          {dashboard && !isAdmin && productStatistics && (
            <section className={`${productDashboardStyles.panel} ${styles.staffPriorities}`} aria-labelledby="staff-stock-priorities-heading">
              <div className={productDashboardStyles.panelHeading}>
                <div><h3 id="staff-stock-priorities-heading" className={productDashboardStyles.priorityHeading}><AlertTriangle size={18} aria-hidden="true" />Việc cần xử lý</h3><p>Theo trạng thái hiện tại.</p></div>
              </div>
              {productStatistics.outOfStockProducts === 0 && productStatistics.lowStockVariants === 0 ? (
                <div className={productDashboardStyles.allClear} role="status"><CheckCircle2 size={20} aria-hidden="true" /><span>Không có cảnh báo cần xử lý.</span></div>
              ) : (
                <ul className={productDashboardStyles.priorities}>
                  {productStatistics.outOfStockProducts > 0 && (
                    <li>
                      <Link className={productDashboardStyles.priorityLink} to="/admin/products?isActive=true&inStock=false">
                        <span className={productDashboardStyles.priorityName}>Hết hàng</span>
                        <span className={productDashboardStyles.priorityCount}>{number(productStatistics.outOfStockProducts)} <small>sản phẩm</small></span>
                        <ChevronRight size={16} aria-hidden="true" />
                      </Link>
                    </li>
                  )}
                  {productStatistics.lowStockVariants > 0 && (
                    <li>
                      <Link className={productDashboardStyles.priorityLink} to="/admin/statistics/products#stock-alerts">
                        <span className={productDashboardStyles.priorityName}>Tồn kho thấp</span>
                        <span className={productDashboardStyles.priorityCount}>{number(productStatistics.lowStockVariants)} <small>biến thể</small></span>
                        <ChevronRight size={16} aria-hidden="true" />
                      </Link>
                    </li>
                  )}
                </ul>
              )}
            </section>
          )}

          {(() => {
            const statusPanel = (
              <section className={styles.panel} aria-labelledby="status-heading">
                <div className={styles.panelHeading}>
                  <div>
                    <h2 id="status-heading">Số lượng theo trạng thái</h2>
                    <p>{number(status?.totalOrders ?? 0)} đơn</p>
                  </div>
                </div>
                {status && <OrderStatusChart status={status} />}
              </section>
            );

            const paymentPanel = (
              <section className={styles.panel} aria-labelledby="payment-heading">
                <div className={styles.panelHeading}>
                  <div>
                    <h2 id="payment-heading">Thanh toán và phương thức</h2>
                    <p>{number(payment?.totalOrders ?? 0)} đơn</p>
                  </div>
                </div>
                <div className={styles.paymentColumns}>
                  <div>
                    <h3>Trạng thái thanh toán</h3>
                    {payment && ([
                      ['PENDING', 'Chờ thanh toán'], ['PENDING_COD', 'Chờ thanh toán COD'], ['PAID', 'Đã thanh toán'], ['FAILED', 'Thất bại'], ['REFUNDED', 'Hoàn tiền'],
                    ] as const).map(([key, label]) => <div className={styles.metricRow} key={key}>
                      <span>{label}</span>
                      <strong>{number(payment.paymentStatuses[key] ?? 0)}</strong>
                    </div>)}
                  </div>
                  <div>
                    <h3>Phương thức</h3>
                    {payment && paymentMethodKeys.map(key => <div className={styles.metricRow} key={key}>
                      <span>{key === 'cod' ? 'COD' : key === 'vnPay' ? 'VNPay' : key}</span>
                      <strong>{number(payment.paymentMethods[key] ?? 0)}</strong>
                    </div>)}
                  </div>
                </div>
              </section>
            );

            return (
              <>
                {isAdmin && (
                  <div className={styles.chartsRow}>
                    <section className={styles.chartPanel} aria-labelledby="revenue-chart-heading">
                      <div className={styles.panelHeading}>
                        <div><h2 id="revenue-chart-heading">Doanh thu hóa đơn và thực nhận</h2><p>{number(revenue?.totalOrders ?? 0)} hóa đơn · Thực nhận {formatCurrencyVND(netRevenue?.netRevenue ?? 0)}</p></div>
                        <div className={styles.chartPeriods} role="group" aria-label="Cách gom nhóm biểu đồ">
                          {([{ value: 'day', label: 'Ngày' }, { value: 'month', label: 'Tháng' }, { value: 'year', label: 'Năm' }] as const).map(option => (
                            <Button key={option.value} type="button" size="sm" variant={period === option.value ? 'primary' : 'outline'}
                              aria-pressed={period === option.value} onClick={() => {
                                if (period !== option.value) { setLoading(true); setError(''); setPeriod(option.value); }
                              }}>{option.label}</Button>
                          ))}
                        </div>
                      </div>
                      {chart.points.length ? (
                        <div className={styles.chartWrap} ref={setChartElement}>
                          <svg viewBox={`0 0 ${chart.width} ${chart.height}`} role="img" aria-label="Biểu đồ cột tổng giá trị hóa đơn và doanh thu thực nhận theo thời gian">
                            {chart.axisTicks.map(({ value, y }) => (
                              <g key={value}>
                                <line x1={chart.padX} x2={chart.width - chart.padRight} y1={y} y2={y} className={styles.gridLine} />
                                <text x={chart.padX - 8} y={y + 4} textAnchor="end" className={styles.axisLabel}>
                                  {formatCompactCurrency(value)}
                                </text>
                              </g>
                            ))}
                            {chart.barGroups.map((group, index) => (
                              <g key={chart.points[index].label}>
                                <rect x={group.gross.x} y={group.gross.y} width={chart.barWidth} height={group.gross.height} rx="2" className={styles.grossBar}>
                                  <title>{chart.points[index].label}: Giá trị hóa đơn {formatCurrencyVND(chart.points[index].revenue)} · {chart.points[index].orderCount} đơn</title>
                                </rect>
                                <rect x={group.net.x} y={group.net.y} width={chart.barWidth} height={group.net.height} rx="2" className={styles.netBar}>
                                  <title>{chart.points[index].label}: Doanh thu thực nhận {formatCurrencyVND(chart.points[index].netRevenue)}</title>
                                </rect>
                                {(chart.points.length <= 8 || index % Math.ceil(chart.points.length / 8) === 0) && <text x={group.center} y={chart.height - 10} textAnchor="middle" className={styles.axisLabel}>{chart.points[index].label}</text>}
                              </g>
                            ))}
                          </svg>
                          <div className={styles.chartLegend}><span><i className={styles.grossLegend} />Tổng giá trị hóa đơn</span><span><i className={styles.netLegend} />Doanh thu thực nhận</span></div>
                        </div>
                      ) : <p className={styles.message}>Chưa có dữ liệu doanh thu.</p>}
                    </section>
                    {statusPanel}
                  </div>
                )}

                {dashboard && !isAdmin && productStatistics ? (
                  <StockAlertsTable threshold={productStatistics.lowStockThreshold} />
                ) : isAdmin ? (
                  paymentPanel
                ) : (
                  <div className={styles.detailsGrid}>
                    {statusPanel}
                    {paymentPanel}
                  </div>
                )}
              </>
            );
          })()}
        </>
      )}
    </div>
  );
}
