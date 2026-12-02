import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRealtimeRefresh } from '../ws/useRealtimeRefresh';
import { Link } from 'react-router-dom';
import { CalendarDays, RefreshCw, ShoppingCart, CircleDollarSign, RotateCcw, Package, PackageCheck, Clock3, Ban, ChevronRight, CheckCircle2, ArrowUp, ArrowDown, Minus, AlertTriangle } from 'lucide-react';
import AdminNav from '../components/admin/AdminNav';
import StockAlertsTable from '../components/admin/StockAlertsTable';
import { Button, Input, Select } from '../components/ui';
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
const currentMonthRange = (today: string) => ({
  from: `${today.slice(0, 7)}-01`,
  to: today,
});
const previousMonthToDateRange = (range: { from: string; to: string }) => {
  const [year, month] = range.from.split('-').map(Number);
  const previousMonthStart = new Date(Date.UTC(year, month - 2, 1));
  const previousMonthDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
  const currentPeriodDays =
    Math.floor(
      (Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`)) /
        86_400_000
    ) + 1;
  const previousMonthEnd = new Date(
    Date.UTC(year, month - 2, Math.min(currentPeriodDays, previousMonthDays))
  );
  return {
    from: previousMonthStart.toISOString().slice(0, 10),
    to: previousMonthEnd.toISOString().slice(0, 10),
  };
};
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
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

function MonthComparison({
  current,
  previous,
  format = number,
}: {
  current: number;
  previous: number;
  format?: (value: number) => string;
}) {
  const difference = current - previous;
  const Icon = difference > 0 ? ArrowUp : difference < 0 ? ArrowDown : Minus;
  const colorClass = difference > 0
    ? styles.comparisonGood
    : difference < 0
      ? styles.comparisonBad
      : styles.comparisonNeutral;
  const change =
    difference === 0
      ? 'Không đổi'
      : previous === 0
        ? `${difference > 0 ? '+' : '−'}${format(Math.abs(difference))} · mới phát sinh`
        : `${difference > 0 ? '+' : '−'}${format(Math.abs(difference))} (${difference > 0 ? '+' : '−'}${percentage((Math.abs(difference) / previous) * 100)}%)`;

  return (
    <span
      className={`${styles.comparison} ${colorClass}`}
      title={`Tháng này: ${format(current)} · Cùng kỳ tháng trước: ${format(previous)}`}
    >
      <Icon size={13} aria-hidden="true" />
      {change}
    </span>
  );
}

const statusLabels: Record<keyof OrderStatusStatistics['counts'], string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PROCESSING: 'Đang xử lý',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
  RETURNED: 'Đã trả',
};

export default function AdminDashboardPage({ dashboard = false }: { dashboard?: boolean }) {
  const { isAdmin } = useAuth();
  const today = todayDate();
  const [appliedRange, setAppliedRange] = useState(() =>
    dashboard ? currentMonthRange(today) : { from: daysBefore(today, 29), to: today }
  );
  const [draftRange, setDraftRange] = useState(appliedRange);
  const [period, setPeriod] = useState<Period>('day');
  const [overview, setOverview] = useState<OrderOverviewStatistics | null>(null);
  const [revenue, setRevenue] = useState<RevenueStatistics | null>(null);
  const [netRevenue, setNetRevenue] = useState<NetRevenueStatistics | null>(null);
  const [previousOverview, setPreviousOverview] = useState<OrderOverviewStatistics | null>(null);
  const [previousRevenue, setPreviousRevenue] = useState<RevenueStatistics | null>(null);
  const [previousNetRevenue, setPreviousNetRevenue] = useState<NetRevenueStatistics | null>(null);
  const [status, setStatus] = useState<OrderStatusStatistics | null>(null);
  const [payment, setPayment] = useState<PaymentStatistics | null>(null);
  const [average, setAverage] = useState<AverageOrderValueStatistics | null>(null);
  const [returnOverview, setReturnOverview] = useState<ReturnOverviewStatistics | null>(null);
  const [productStatistics, setProductStatistics] = useState<ProductStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rangeError, setRangeError] = useState('');
  const [reload, setReload] = useState(0);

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
  const comparisonRange = useMemo(
    () => (dashboard ? previousMonthToDateRange(appliedRange) : null),
    [dashboard, appliedRange]
  );

  useEffect(() => {
    const controller = new AbortController();

    const loadStatistics = async () => {
      try {
        const [overviewData, paymentData, returnOverviewData, productStatisticsData] = await Promise.all([
          orderService.getOrderOverviewStatistics(appliedRange, controller.signal),
          orderService.getPaymentStatistics(appliedRange, controller.signal),
          dashboard ? returnStatisticsService.getOverview(appliedRange, controller.signal) : Promise.resolve(null),
          dashboard ? dashboardService.getProductStatistics(controller.signal, 30, { topLimit: 5, ...appliedRange }) : Promise.resolve(null),
        ]);
        if (controller.signal.aborted) return;
        setOverview(overviewData);
        setPayment(paymentData);
        setReturnOverview(returnOverviewData);
        setProductStatistics(productStatisticsData);

        if (isAdmin) {
          const [revenueData, netRevenueData, statusData, averageData] = await Promise.all([
            orderService.getOrderRevenueStatistics(dashboard ? 'day' : period, appliedRange, controller.signal),
            orderService.getOrderNetRevenueStatistics(period, appliedRange, controller.signal),
            orderService.getOrderStatusStatistics(appliedRange, controller.signal),
            dashboard ? Promise.resolve(null) : orderService.getAverageOrderValueStatistics(appliedRange, controller.signal),
          ]);
          if (controller.signal.aborted) return;
          let previousOverviewData: OrderOverviewStatistics | null = null;
          let previousRevenueData: RevenueStatistics | null = null;
          let previousNetRevenueData: NetRevenueStatistics | null = null;

          if (dashboard && comparisonRange) {
            [
              previousOverviewData,
              previousRevenueData,
              previousNetRevenueData,
            ] = await Promise.all([
              orderService.getOrderOverviewStatistics(comparisonRange, controller.signal),
              orderService.getOrderRevenueStatistics('day', comparisonRange, controller.signal),
              orderService.getOrderNetRevenueStatistics('day', comparisonRange, controller.signal),
            ]);
            if (controller.signal.aborted) return;
          }

          setRevenue(revenueData);
          setNetRevenue(netRevenueData);
          setStatus(statusData);
          setAverage(averageData);
          setPreviousOverview(previousOverviewData);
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
          setPreviousOverview(null);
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

  const applyRange = (event: FormEvent) => {
    event.preventDefault();
    if (!validDate(draftRange.from) || !validDate(draftRange.to)) {
      setRangeError('Chọn đủ ngày bắt đầu và ngày kết thúc hợp lệ.');
      return;
    }
    if (draftRange.from > draftRange.to) {
      setRangeError('Từ ngày phải trước hoặc bằng đến ngày.');
      return;
    }
    if (draftRange.to > today) {
      setRangeError('Không thể chọn ngày trong tương lai.');
      return;
    }
    setRangeError('');
    setError('');
    if (draftRange.from !== appliedRange.from || draftRange.to !== appliedRange.to) {
      setLoading(true);
      setAppliedRange({ ...draftRange });
    }
  };

  const chart = useMemo(() => {
    const points = (revenue?.points ?? []).map(point => ({
      ...point,
      netRevenue: netRevenue?.points.find(netPoint => netPoint.label === point.label)?.netRevenue ?? 0,
    }));
    const max = Math.max(...points.flatMap(point => [point.revenue, point.netRevenue]), 1);
    const width = 840;
    const height = 280;
    const padX = 72;
    const padRight = 16;
    const padY = 16;
    const plotHeight = height - padY * 2;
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
        gross: { x: center - barWidth - barGap / 2, y: height - padY - grossHeight, height: grossHeight },
        net: { x: center + barGap / 2, y: height - padY - netHeight, height: netHeight },
      };
    });
    return { points, barGroups, barWidth, width, height, axisTicks, padX, padRight };
  }, [revenue, netRevenue]);

  const paymentMethodKeys = Object.keys(payment?.paymentMethods ?? {});

  return (
    <div className={`${styles.page} container py-8 sm:py-10`}>
      <AdminNav
        title={dashboard ? 'Dashboard' : 'Thống kê đơn hàng'}
        subtitle={dashboard
          ? `Tổng quan tháng ${Number(appliedRange.from.slice(5, 7))}/${appliedRange.from.slice(0, 4)} đến hiện tại · So sánh với tháng trước đến ngày tương ứng.`
          : 'Theo dõi đơn hàng, trạng thái thanh toán và các chỉ số phù hợp với quyền truy cập.'}
        actions={<Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={() => setReload(value => value + 1)}>Làm mới</Button>}
      />

      {!dashboard && (
        <form className={styles.toolbar} onSubmit={applyRange} noValidate>
          <div className={styles.dateFields}>
            <Input label="Từ ngày" type="date" value={draftRange.from} min="1000-01-01" max={draftRange.to < today ? draftRange.to : today} onChange={event => { setDraftRange(old => ({ ...old, from: event.target.value })); setRangeError(''); }} />
            <Input label="Đến ngày" type="date" value={draftRange.to} min={draftRange.from} max={today} onChange={event => { setDraftRange(old => ({ ...old, to: event.target.value })); setRangeError(''); }} />
          </div>
          <Select label="Cách gom nhóm" value={period} onChange={event => {
            const value = event.target.value as Period;
            if (value !== period) {
              setLoading(true);
              setError('');
              setPeriod(value);
            }
          }} options={[{ value: 'day', label: 'Theo ngày' }, { value: 'month', label: 'Theo tháng' }, { value: 'year', label: 'Theo năm' }]} />
          <Button type="submit" icon={CalendarDays} loading={loading}>Áp dụng</Button>
          {rangeError && <p role="alert" className={styles.filterError}>{rangeError}</p>}
        </form>
      )}

      {loading && <p role="status" className={styles.message}>Đang tổng hợp số liệu đơn hàng...</p>}
      {error && <div role="alert" className={styles.error}>{error}</div>}

      {!loading && !error && overview && (
        <>
          <section className={`${styles.cards} ${!isAdmin ? styles.staffCards : ''} ${dashboard ? styles.dashboardCards : ''}`} aria-label="Tổng quan đơn hàng">
            <article className={`${styles.card} ${styles.featured}`}>
              <div className={styles.cardLabel}><span>Tổng đơn hàng</span><ShoppingCart size={18} /></div>
              <strong>{number(overview.totalOrders)}</strong>
              {dashboard && previousOverview && <MonthComparison current={overview.totalOrders} previous={previousOverview.totalOrders} />}
              <p>{dashboard ? 'Từ đầu tháng đến hiện tại' : 'Trong khoảng thời gian đang xem'}</p>
            </article>
            {isAdmin && revenue && netRevenue && <>
              <article className={styles.card}>
                <div className={styles.cardLabel}><span>Tổng giá trị hóa đơn</span><CircleDollarSign size={18} /></div>
                <strong>{formatCurrencyVND(revenue.totalRevenue)}</strong>
                {dashboard && previousRevenue && <MonthComparison current={revenue.totalRevenue} previous={previousRevenue.totalRevenue} format={formatCurrencyVND} />}
                <p>{dashboard ? 'Từ đầu tháng đến hiện tại' : 'Mọi hóa đơn tạo trong kỳ'}</p>
              </article>
              <article className={styles.card}>
                <div className={styles.cardLabel}><span>Doanh thu thực nhận</span><CircleDollarSign size={18} /></div>
                <strong>{formatCurrencyVND(netRevenue.netRevenue)}</strong>
                {dashboard && previousNetRevenue && <MonthComparison current={netRevenue.netRevenue} previous={previousNetRevenue.netRevenue} format={formatCurrencyVND} />}
                <p>Đã trừ các khoản hoàn thành công</p>
              </article>
            </>}
            {dashboard && !isAdmin && <>
              <article className={`${styles.card} ${styles.staffSuccessCard}`}><div className={styles.cardLabel}><span>Đơn hoàn thành</span><PackageCheck size={18} /></div><strong>{number(overview.completedOrders)}</strong><p>Trạng thái DELIVERED</p></article>
              <Link
                to="/admin/orders"
                className={`${styles.card} ${styles.staffWarningCard} ${styles.cardLink}`}
                aria-label="Xem các đơn hàng đang xử lý hoặc giao"
              >
                <div className={styles.cardLabel}><span>Đang xử lý / giao</span><Clock3 size={18} /></div>
                <strong>{number(overview.processingOrders)}</strong>
                <p>PROCESSING và SHIPPING</p>
              </Link>
              <article className={`${styles.card} ${styles.staffErrorCard}`}><div className={styles.cardLabel}><span>Đơn đã hủy</span><Ban size={18} /></div><strong>{number(overview.cancelledOrders)}</strong><p>Trạng thái CANCELLED</p></article>
            </>}
            {!dashboard && isAdmin && <article className={styles.card}><div className={styles.cardLabel}><span>Giá trị đơn trung bình</span><CircleDollarSign size={18} /></div><strong>{formatCurrencyVND(average?.averageOrderValue ?? 0)}</strong><p>{number(average?.eligibleOrders ?? 0)} đơn đủ điều kiện</p></article>}
            {dashboard && productStatistics && <article className={styles.card}><div className={styles.cardLabel}><span>Tồn kho hiện tại</span><Package size={18} /></div><strong>{number(productStatistics.totalStock)}</strong><p>Đơn vị ở các biến thể đang bật</p></article>}
            {dashboard && !isAdmin && returnOverview && (
              <Link
                to="/admin/returns"
                className={`${styles.card} ${styles.staffWarningCard} ${styles.cardLink}`}
                aria-label="Xem danh sách yêu cầu đổi trả"
              >
                <div className={styles.cardLabel}><span>Tổng yêu cầu trả</span><RotateCcw size={18} /></div>
                <strong>{number(returnOverview.totalReturnRequests)}</strong>
                <p>Phiếu trả phát sinh trong kỳ</p>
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

          {isAdmin && <section className={styles.chartPanel} aria-labelledby="revenue-chart-heading">
            <div className={styles.panelHeading}>
              <div><h2 id="revenue-chart-heading">Doanh thu hóa đơn và thực nhận</h2><p>{number(revenue?.totalOrders ?? 0)} hóa đơn · Thực nhận {formatCurrencyVND(netRevenue?.netRevenue ?? 0)}</p></div>
              <span className={styles.periodLabel}>{dashboard ? 'Theo ngày · tháng hiện tại' : period === 'day' ? 'Ngày' : period === 'month' ? 'Tháng' : 'Năm'}</span>
            </div>
            {chart.points.length ? (
              <div className={styles.chartWrap}>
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
                      {(chart.points.length <= 12 || index % Math.ceil(chart.points.length / 12) === 0) && <text x={group.center} y={chart.height - 2} textAnchor="middle" className={styles.axisLabel}>{chart.points[index].label}</text>}
                    </g>
                  ))}
                </svg>
                <div className={styles.chartLegend}><span><i className={styles.grossLegend} />Tổng giá trị hóa đơn</span><span><i className={styles.netLegend} />Doanh thu thực nhận</span></div>
              </div>
            ) : <p className={styles.message}>Chưa có dữ liệu doanh thu.</p>}
          </section>}

          {dashboard && !isAdmin && productStatistics ? (
            <StockAlertsTable threshold={productStatistics.lowStockThreshold} />
          ) : (
            <div className={styles.detailsGrid}>
              <section className={styles.panel} aria-labelledby="status-heading">
                <div className={styles.panelHeading}>
                  <div>
                    <h2 id="status-heading">Số lượng theo trạng thái</h2>
                    <p>{number(status?.totalOrders ?? 0)} đơn</p>
                  </div>
                </div>
                <div className={styles.statusList}>
                  {status && (Object.keys(statusLabels) as Array<keyof typeof statusLabels>).map(key => (
                    <div className={styles.statusRow} key={key}>
                      <span>{statusLabels[key]}</span>
                      <strong>{number(status.counts[key] ?? 0)}</strong>
                      <div className={styles.track}><div style={{ width: `${status.totalOrders ? ((status.counts[key] ?? 0) / status.totalOrders) * 100 : 0}%` }} /></div>
                    </div>
                  ))}
                </div>
              </section>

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
            </div>
          )}
        </>
      )}
    </div>
  );
}
