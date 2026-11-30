import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, RefreshCw, ShoppingCart, CircleDollarSign, RotateCcw, Package, PackageCheck, Clock3, Ban, ChevronRight, CheckCircle2 } from 'lucide-react';
import AdminNav from '../components/admin/AdminNav';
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
import styles from './AdminOrderStatisticsPage.module.css';
import productDashboardStyles from './AdminDashboardPage.module.css';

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
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const number = (value: number) => value.toLocaleString('vi-VN');

const statusLabels: Record<keyof OrderStatusStatistics['counts'], string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PROCESSING: 'Đang xử lý',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
  RETURNED: 'Đã trả',
};

export default function AdminOrderStatisticsPage({ dashboard = false }: { dashboard?: boolean }) {
  const { isAdmin } = useAuth();
  const today = todayDate();
  const [appliedRange, setAppliedRange] = useState({ from: daysBefore(today, 29), to: today });
  const [draftRange, setDraftRange] = useState(appliedRange);
  const [period, setPeriod] = useState<Period>('day');
  const [overview, setOverview] = useState<OrderOverviewStatistics | null>(null);
  const [revenue, setRevenue] = useState<RevenueStatistics | null>(null);
  const [netRevenue, setNetRevenue] = useState<NetRevenueStatistics | null>(null);
  const [status, setStatus] = useState<OrderStatusStatistics | null>(null);
  const [payment, setPayment] = useState<PaymentStatistics | null>(null);
  const [average, setAverage] = useState<AverageOrderValueStatistics | null>(null);
  const [returnOverview, setReturnOverview] = useState<ReturnOverviewStatistics | null>(null);
  const [productStatistics, setProductStatistics] = useState<ProductStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rangeError, setRangeError] = useState('');
  const [reload, setReload] = useState(0);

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
            orderService.getOrderRevenueStatistics(period, appliedRange, controller.signal),
            orderService.getOrderNetRevenueStatistics(period, appliedRange, controller.signal),
            orderService.getOrderStatusStatistics(appliedRange, controller.signal),
            dashboard ? Promise.resolve(null) : orderService.getAverageOrderValueStatistics(appliedRange, controller.signal),
          ]);
          if (controller.signal.aborted) return;
          setRevenue(revenueData);
          setNetRevenue(netRevenueData);
          setStatus(statusData);
          setAverage(averageData);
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
        }
      } catch (reason) {
        if (!controller.signal.aborted) setError(extractErrorMessage(reason, 'Không tải được thống kê đơn hàng.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadStatistics();
    return () => controller.abort();
  }, [appliedRange, period, reload, isAdmin, dashboard]);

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
    const padX = 16;
    const padY = 16;
    const plotHeight = height - padY * 2;
    const groupWidth = points.length ? (width - padX * 2) / points.length : 0;
    const barWidth = Math.min(20, groupWidth * 0.36);
    const barGap = Math.min(4, groupWidth * 0.08);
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
    return { points, barGroups, barWidth, width, height, max };
  }, [revenue, netRevenue]);

  return (
    <div className={`${styles.page} container py-8 sm:py-10`}>
      <AdminNav
        title={dashboard ? 'Dashboard' : 'Thống kê đơn hàng'}
        subtitle="Theo dõi đơn hàng, trạng thái thanh toán và các chỉ số phù hợp với quyền truy cập."
        actions={<Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={() => setReload(value => value + 1)}>Làm mới</Button>}
      />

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

      {loading && <p role="status" className={styles.message}>Đang tổng hợp số liệu đơn hàng...</p>}
      {error && <div role="alert" className={styles.error}>{error}</div>}

      {!loading && !error && overview && (
        <>
          <section className={`${styles.cards} ${!isAdmin ? styles.staffCards : ''} ${dashboard ? styles.dashboardCards : ''}`} aria-label="Tổng quan đơn hàng">
            <article className={`${styles.card} ${styles.featured}`}><div className={styles.cardLabel}><span>Tổng đơn hàng</span><ShoppingCart size={18} /></div><strong>{number(overview.totalOrders)}</strong><p>Trong khoảng thời gian đang xem</p></article>
            {isAdmin && revenue && netRevenue && <>
              <article className={styles.card}><div className={styles.cardLabel}><span>Tổng giá trị hóa đơn</span><CircleDollarSign size={18} /></div><strong>{formatCurrencyVND(revenue.totalRevenue)}</strong><p>Mọi hóa đơn tạo trong kỳ</p></article>
              <article className={styles.card}><div className={styles.cardLabel}><span>Doanh thu thực nhận</span><CircleDollarSign size={18} /></div><strong>{formatCurrencyVND(netRevenue.netRevenue)}</strong><p>Đã trừ các khoản hoàn thành công</p></article>
            </>}
            {dashboard && !isAdmin && <>
              <article className={styles.card}><div className={styles.cardLabel}><span>Đơn hoàn thành</span><PackageCheck size={18} /></div><strong>{number(overview.completedOrders)}</strong><p>Trạng thái DELIVERED</p></article>
              <article className={styles.card}><div className={styles.cardLabel}><span>Đang xử lý / giao</span><Clock3 size={18} /></div><strong>{number(overview.processingOrders)}</strong><p>PROCESSING và SHIPPING</p></article>
              <article className={styles.card}><div className={styles.cardLabel}><span>Đơn đã hủy</span><Ban size={18} /></div><strong>{number(overview.cancelledOrders)}</strong><p>Trạng thái CANCELLED</p></article>
            </>}
            {!dashboard && isAdmin && <article className={styles.card}><div className={styles.cardLabel}><span>Giá trị đơn trung bình</span><CircleDollarSign size={18} /></div><strong>{formatCurrencyVND(average?.averageOrderValue ?? 0)}</strong><p>{number(average?.eligibleOrders ?? 0)} đơn đủ điều kiện</p></article>}
            {dashboard && productStatistics && <article className={styles.card}><div className={styles.cardLabel}><span>Tồn kho hiện tại</span><Package size={18} /></div><strong>{number(productStatistics.totalStock)}</strong><p>Đơn vị ở các biến thể đang bật</p></article>}
            {dashboard && !isAdmin && returnOverview && <article className={styles.card}><div className={styles.cardLabel}><span>Tổng yêu cầu trả</span><RotateCcw size={18} /></div><strong>{number(returnOverview.totalReturnRequests)}</strong><p>Phiếu trả phát sinh trong kỳ</p></article>}
          </section>

          {dashboard && !isAdmin && productStatistics && (
            <section className={`${productDashboardStyles.panel} ${styles.staffPriorities}`} aria-labelledby="staff-stock-priorities-heading">
              <div className={productDashboardStyles.panelHeading}>
                <div><h3 id="staff-stock-priorities-heading">Việc cần xử lý</h3><p>Theo trạng thái hiện tại.</p></div>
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
              <span className={styles.periodLabel}>{period === 'day' ? 'Ngày' : period === 'month' ? 'Tháng' : 'Năm'}</span>
            </div>
            {chart.points.length ? (
              <div className={styles.chartWrap}>
                <svg viewBox={`0 0 ${chart.width} ${chart.height}`} role="img" aria-label="Biểu đồ cột tổng giá trị hóa đơn và doanh thu thực nhận theo thời gian">
                  {[0, 1, 2, 3, 4].map(index => {
                    const y = 16 + index * ((chart.height - 32) / 4);
                    return <line key={index} x1="16" x2={chart.width - 16} y1={y} y2={y} className={styles.gridLine} />;
                  })}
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

          <div className={styles.detailsGrid}>
            <section className={styles.panel} aria-labelledby="status-heading">
              <div className={styles.panelHeading}><div><h2 id="status-heading">Số lượng theo trạng thái</h2><p>{number(status?.totalOrders ?? 0)} đơn</p></div></div>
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
              <div className={styles.panelHeading}><div><h2 id="payment-heading">Thanh toán và phương thức</h2><p>{number(payment?.totalOrders ?? 0)} đơn</p></div></div>
              <div className={styles.paymentColumns}>
                <div>
                  <h3>Trạng thái thanh toán</h3>
                  {payment && ([
                    ['PENDING', 'Chờ thanh toán'], ['PENDING_COD', 'Chờ thanh toán COD'], ['PAID', 'Đã thanh toán'], ['FAILED', 'Thất bại'], ['REFUNDED', 'Hoàn tiền'],
                  ] as const).map(([key, label]) => <div className={styles.metricRow} key={key}><span>{label}</span><strong>{number(payment.paymentStatuses[key] ?? 0)}</strong></div>)}
                </div>
                <div>
                  <h3>Phương thức</h3>
                  {payment && Object.entries(payment.paymentMethods).map(([key, value]) => <div className={styles.metricRow} key={key}><span>{key === 'cod' ? 'COD' : key === 'vnPay' ? 'VNPay' : key}</span><strong>{number(value)}</strong></div>)}
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
