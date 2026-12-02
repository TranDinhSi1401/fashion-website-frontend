import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  MessageSquare,
  CircleDollarSign,
  PackageSearch,
  Percent,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Truck,
  Wallet,
} from 'lucide-react';
import AdminNav from '../components/admin/AdminNav';
import StatisticsPeriodControls, { type DateRange } from '../components/admin/StatisticsPeriodControls';
import MetricInfo from '../components/admin/MetricInfo';
import StatisticsAlerts, { type StatisticsAlert } from '../components/admin/StatisticsAlerts';
import { Badge, Button, Select } from '../components/ui';
import { RETURN_REASON_META } from '../constants/returnMeta';
import { useAuth } from '../context/AuthContext';
import { returnStatisticsService } from '../services/returnStatisticsService';
import type { ReturnReason, ReturnRequestStatus } from '../types/return';
import type {
  CustomerRiskStatistics,
  ReturnFinancialPeriod,
  ReturnFinancialStatistics,
  ReturnOverviewStatistics,
  ReturnProductStatistics,
  ReturnReasonStatistics,
  ReturnSlaStatistics,
} from '../types/returnStatistics';
import { extractErrorMessage, formatCurrencyVND } from '../utils/format';
import styles from './AdminReturnStatisticsPage.module.css';

interface SectionState<T> {
  data: T | null;
  loading: boolean;
  error: string;
  forbidden?: boolean;
}

const todayDate = () => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day']
    .map((type) => parts.find((part) => part.type === type)!.value)
    .join('-');
};

const daysBefore = (value: string, days: number) => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};

const num = (value?: number | null) => (value ?? 0).toLocaleString('vi-VN');
const pct = (value?: number | null) => `${(value ?? 0).toFixed(2)}%`;

const hoursLabel = (hours?: number | null) => {
  const val = hours ?? 0;
  if (val >= 24) {
    const days = Math.floor(val / 24);
    const remHours = Math.round(val % 24);
    return remHours > 0 ? `${days} ngày ${remHours} giờ` : `${days} ngày`;
  }
  return `${val.toFixed(1)} giờ`;
};

const weekLabel = (label: string) => {
  const match = /^\d{4}-(\d{2})-(\d{2})/.exec(label);
  return match ? `Tuần ${match[2]}/${match[1]}` : label;
};

const shortPeriodLabel = (label: string, period: ReturnFinancialPeriod) => {
  if (period === 'week') return weekLabel(label);
  if (period === 'month') {
    const match = /^(\d{4})-(\d{2})/.exec(label);
    return match ? `${match[2]}/${match[1]}` : label;
  }
  const match = /^\d{4}-(\d{2})-(\d{2})/.exec(label);
  return match ? `${match[2]}/${match[1]}` : label;
};

const compactVnd = (value: number) => {
  if (value <= 0) return '0';
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} tỷ`;
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return `${Math.round(value)}`;
};

const niceAxisMax = (rawMax: number) => {
  if (rawMax <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
};

const REASON_COLORS: Record<ReturnReason, string> = {
  DEFECTIVE: '#D0021B',
  WRONG_ITEM: '#E67E22',
  CHANGE_OF_MIND: '#2563EB',
};

const REASON_FALLBACK_PALETTE = ['#D0021B', '#E67E22', '#2563EB'];

const getReasonColor = (
  reason?: string | null,
  displayName?: string | null,
  index = 0
): string => {
  const normalized = reason?.trim().toUpperCase() as ReturnReason | undefined;
  if (normalized && normalized in REASON_COLORS) {
    return REASON_COLORS[normalized];
  }
  const label = displayName?.toLowerCase() ?? '';
  if (label.includes('lỗi')) return '#D0021B';
  if (label.includes('sai')) return '#E67E22';
  if (label.includes('đổi ý')) return '#2563EB';
  return REASON_FALLBACK_PALETTE[index % REASON_FALLBACK_PALETTE.length];
};

const STATUS_BAR_COLORS: Partial<Record<ReturnRequestStatus, string>> = {
  PENDING_APPROVAL: '#E67E22',
  WAITING_FOR_RETURN_DELIVERY: '#333333',
  INSPECTING: '#8A642D',
  WAITING_CUSTOMER_FEEDBACK: '#D49B27',
  WAITING_REFUND: '#C5A059',
  REFUNDED: '#1F8B4C',
  REJECTED: '#D0021B',
  CANCELLED: '#888888',
};

function useSection<T>(
  enabled: boolean,
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: unknown[],
  fallbackError: string
): SectionState<T> {
  const [state, setState] = useState<SectionState<T>>({
    data: null,
    loading: enabled,
    error: '',
    forbidden: false,
  });

  useEffect(() => {
    if (!enabled) {
      setState({ data: null, loading: false, error: '', forbidden: false });
      return;
    }

    const controller = new AbortController();
    setState((prev) => ({ ...prev, loading: true, error: '', forbidden: false }));

    fetcher(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setState({ data, loading: false, error: '', forbidden: false });
        }
      })
      .catch((err: any) => {
        if (controller.signal.aborted) return;
        const status = err?.response?.status;
        if (status === 403) {
          setState({
            data: null,
            loading: false,
            error: 'Bạn không có quyền xem mục này.',
            forbidden: true,
          });
          return;
        }
        setState({
          data: null,
          loading: false,
          error: extractErrorMessage(err, fallbackError),
          forbidden: false,
        });
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return state;
}

export default function AdminReturnStatisticsPage() {
  const { isAdmin } = useAuth();
  const today = todayDate();

  const [appliedRange, setAppliedRange] = useState<DateRange>(() => ({
    from: daysBefore(today, 29),
    to: today,
  }));
  const [activePreset, setActivePreset] = useState<number | null>(30);

  const [period, setPeriod] = useState<ReturnFinancialPeriod>('day');
  const [hoveredChartIndex, setHoveredChartIndex] = useState<number | null>(null);
  const [topLimit, setTopLimit] = useState<number>(10);
  const [minReturns, setMinReturns] = useState<number>(2);
  const [reload, setReload] = useState<number>(0);

  const overview = useSection<ReturnOverviewStatistics>(
    true,
    (signal) => returnStatisticsService.getOverview(appliedRange, signal),
    [appliedRange, reload],
    'Không tải được thống kê tổng quan trả hàng.'
  );

  const financial = useSection<ReturnFinancialStatistics>(
    true,
    (signal) => returnStatisticsService.getFinancial(period, appliedRange, signal),
    [appliedRange, period, reload],
    'Không tải được thống kê tài chính hoàn tiền.'
  );

  const reasons = useSection<ReturnReasonStatistics>(
    true,
    (signal) => returnStatisticsService.getReasons(appliedRange, signal),
    [appliedRange, reload],
    'Không tải được thống kê lý do trả hàng.'
  );

  const products = useSection<ReturnProductStatistics>(
    true,
    (signal) => returnStatisticsService.getProducts(appliedRange, topLimit, signal),
    [appliedRange, topLimit, reload],
    'Không tải được thống kê sản phẩm bị trả.'
  );

  const sla = useSection<ReturnSlaStatistics>(
    true,
    (signal) => returnStatisticsService.getSlaPerformance(appliedRange, signal),
    [appliedRange, reload],
    'Không tải được thống kê hiệu suất SLA.'
  );

  const customerRisks = useSection<CustomerRiskStatistics>(
    isAdmin,
    (signal) =>
      returnStatisticsService.getCustomerRisks(
        appliedRange,
        { minReturns, topLimit: 10 },
        signal
      ),
    [appliedRange, minReturns, reload],
    'Không tải được danh sách cảnh báo khách hàng.'
  );

  const anyLoading =
    overview.loading ||
    financial.loading ||
    reasons.loading ||
    products.loading ||
    sla.loading ||
    (isAdmin && customerRisks.loading);

  function changeRange(range: DateRange, preset: number | null) {
    setActivePreset(preset);
    if (range.from !== appliedRange.from || range.to !== appliedRange.to) setAppliedRange(range);
  }

  // Financial Combo Chart computation
  const financialChart = useMemo(() => {
    const points = financial.data?.points ?? [];
    const width = 1040;
    const height = 290;
    const padLeft = 58;
    const padRight = 20;
    const padTop = 20;
    const padBottom = 34;
    const plotHeight = height - padTop - padBottom;
    const plotWidth = width - padLeft - padRight;

    const rawMaxBar = Math.max(
      ...points.map((p) =>
        Math.max(p.refundAmount ?? 0, p.shopSubsidizedShippingFee ?? 0)
      ),
      0
    );
    const maxBar = niceAxisMax(rawMaxBar);

    const rawMaxLine = Math.max(...points.map((p) => p.grossDeliveredRevenue ?? 0), 0);
    const maxLine = niceAxisMax(rawMaxLine);

    const slotWidth = points.length > 0 ? plotWidth / points.length : plotWidth;
    const barWidth = Math.min(18, Math.max(5, (slotWidth - 8) / 2));

    const items = points.map((point, index) => {
      const slotX = padLeft + slotWidth * index;
      const centerX = slotX + slotWidth * 0.5;
      const refundH = ((point.refundAmount ?? 0) / maxBar) * plotHeight;
      const shipH = ((point.shopSubsidizedShippingFee ?? 0) / maxBar) * plotHeight;
      const lineY =
        padTop + plotHeight - ((point.grossDeliveredRevenue ?? 0) / maxLine) * plotHeight;
      const formattedLabel = shortPeriodLabel(point.label, period);

      return {
        point,
        formattedLabel,
        slotX,
        centerX,
        refundX: centerX - barWidth - 1,
        refundY: padTop + plotHeight - refundH,
        refundH,
        shipX: centerX + 1,
        shipY: padTop + plotHeight - shipH,
        shipH,
        lineY,
      };
    });

    const linePath = items
      .map((item, idx) => `${idx === 0 ? 'M' : 'L'} ${item.centerX} ${item.lineY}`)
      .join(' ');

    const baselineY = padTop + plotHeight;
    const areaPath = items.length > 0
      ? `${linePath} L ${items[items.length - 1].centerX} ${baselineY} L ${items[0].centerX} ${baselineY} Z`
      : '';

    const yTicks = [0, 1, 2, 3, 4].map((index) => {
      const ratio = (4 - index) / 4;
      const y = padTop + index * (plotHeight / 4);
      return { y, label: compactVnd(maxLine * ratio), isBaseline: index === 4 };
    });

    return {
      items,
      linePath,
      areaPath,
      yTicks,
      width,
      height,
      padLeft,
      padRight,
      padTop,
      plotHeight,
      slotWidth,
      barWidth,
      baselineY,
    };
  }, [financial.data, period]);

  // Donut Chart computation for Reasons
  const reasonDonut = useMemo(() => {
    const list = reasons.data?.reasons ?? [];
    const total = reasons.data?.totalRequests ?? 0;
    const radius = 64;
    const circumference = 2 * Math.PI * radius;

    const segments = list.reduce<
      Array<
        (typeof list)[number] & {
          color: string;
          dashArray: string;
          dashOffset: number;
        }
      >
    >((acc, item, index) => {
      const ratio = total > 0 ? (item.requestCount ?? 0) / total : 0;
      const dash = ratio * circumference;
      const prevDashSum = list
        .slice(0, index)
        .reduce(
          (sum, prev) =>
            sum + (total > 0 ? ((prev.requestCount ?? 0) / total) * circumference : 0),
          0
        );
      acc.push({
        ...item,
        color: getReasonColor(item.reason, item.reasonDisplayName, index),
        dashArray: `${dash} ${circumference - dash}`,
        dashOffset: -prevDashSum,
      });
      return acc;
    }, []);

    return { radius, circumference, segments, total };
  }, [reasons.data]);

  // SLA Gauge computation
  const slaGauge = useMemo(() => {
    const rate = Math.max(0, Math.min(100, sla.data?.slaComplianceRate ?? 0));
    const color =
      rate >= 90 ? '#1F8B4C' : rate >= 70 ? '#E67E22' : '#D0021B';
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    const dash = (rate / 100) * circumference;
    return { rate, color, radius, circumference, dash };
  }, [sla.data]);

  const backlogItems: StatisticsAlert[] = overview.data ? [
    { id: 'approval', title: 'Chờ duyệt', count: overview.data.pendingApprovalCount ?? 0, unit: 'phiếu',
      icon: ClipboardCheck, level: 'warning', href: '/admin/returns?status=PENDING_APPROVAL' },
    { id: 'delivery', title: 'Chờ hàng về', count: overview.data.waitingDeliveryCount ?? 0, unit: 'phiếu',
      icon: Truck, level: 'warning', href: '/admin/returns?status=WAITING_FOR_RETURN_DELIVERY' },
    { id: 'inspection', title: 'Chờ kiểm kho', count: overview.data.inspectingCount ?? 0, unit: 'phiếu',
      icon: PackageSearch, level: 'warning', href: '/admin/returns?status=INSPECTING' },
    { id: 'feedback', title: 'Chờ khách phản hồi', count: overview.data.waitingCustomerFeedbackCount ?? 0, unit: 'phiếu',
      icon: MessageSquare, level: 'warning', href: '/admin/returns?status=WAITING_CUSTOMER_FEEDBACK' },
    { id: 'refund', title: 'Chờ chuyển khoản', count: overview.data.waitingRefundCount ?? 0, unit: 'phiếu',
      icon: Wallet, level: 'warning', href: '/admin/returns?status=WAITING_REFUND' },
    { id: 'dormant', title: 'Lưu kho > 30 ngày', count: overview.data.dormantOver30DaysCount ?? 0, unit: 'phiếu',
      icon: AlarmClock, level: 'danger', href: isAdmin ? '/admin/returns/dormant-reviews' : undefined },
  ] : [];

  return (
    <div className={`${styles.page} container py-4 sm:py-5`}>
      <AdminNav
        compact
        title="Thống kê trả hàng & hoàn tiền"
        actions={<div className={styles.headerActions}>
          <StatisticsPeriodControls activePreset={activePreset} range={appliedRange}
            today={today} loading={anyLoading}
            onPreset={days => changeRange({ from: daysBefore(today, days - 1), to: today }, days)}
            onRange={range => changeRange(range, null)} />
          <Button variant="outline" size="sm" icon={RefreshCw} loading={anyLoading} onClick={() => setReload(value => value + 1)}>Làm mới</Button>
        </div>}
      />

      <section className={styles.overview} aria-label="Tổng quan phiếu trả">
        {overview.loading && (
          <p role="status" className={styles.sectionMessage}>
            Đang tải dữ liệu tổng quan...
          </p>
        )}
        {!overview.loading && overview.error && (
          <div role="alert" className={styles.sectionError}>
            {overview.error}
          </div>
        )}
        {!overview.loading && !overview.error && overview.data && (
          <>
            <div className={styles.kpiGrid4}>
              <article className={`${styles.kpiCard} ${styles.kpiFeatured}`}>
                <div className={styles.kpiLabel}>
                  <span>Tổng yêu cầu trả</span>
                  <RotateCcw size={18} />
                </div>
                <strong>{num(overview.data.totalReturnRequests)}</strong>
                <p>Phiếu trả phát sinh trong kỳ</p>
              </article>

              <article className={styles.kpiCard}>
                <div className={styles.kpiLabel}>
                  <span>Tỷ lệ trả hàng (%)</span>
                  <Percent size={18} />
                </div>
                <strong>{pct(overview.data.orderReturnRate)}</strong>
                <p>
                  {num(overview.data.returnedOrderCount)} /{' '}
                  {num(overview.data.deliveredOrderCount)} đơn đã giao
                </p>
              </article>

              <article className={styles.kpiCard}>
                <div className={styles.kpiLabel}>
                  <span>Tổng tiền đã hoàn</span>
                  <CircleDollarSign size={18} />
                </div>
                <strong>{formatCurrencyVND(overview.data.totalRefundedAmount)}</strong>
                <p>{num(overview.data.refundedRequestCount)} phiếu đã hoàn</p>
              </article>

              <Link
                to="/admin/returns?isOverdue=true"
                className={`${styles.kpiCard} ${(overview.data.activeOverdueCount ?? 0) > 0 ? styles.kpiDanger : ''}`}
              >
                <div className={styles.kpiLabel}>
                  <span>Đang quá hạn SLA</span>
                  <AlarmClock size={18} />
                </div>
                <strong>{num(overview.data.activeOverdueCount)}</strong>
                <p>Phiếu trễ hạn SLA 2 ngày làm việc · Bấm để xử lý ngay</p>
              </Link>
            </div>

            <StatisticsAlerts className={styles.backlogAlerts} label="Việc cần xử lý ngay" items={backlogItems} />
          </>
        )}
      </section>

      {/* 2. FINANCIAL */}
      <section className={styles.section} aria-labelledby="return-financial-heading">
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleWrap}>
            <Wallet size={18} className={styles.sectionIcon} />
            <div>
              <h2 id="return-financial-heading">
                Tài chính Hoàn tiền &amp; Chi phí Ship Ngược
              </h2>
              <p>So sánh tiền bán được với tiền đã hoàn lại và phí ship trả hàng</p>
            </div>
          </div>

          <div className={styles.segmented} role="group" aria-label="Chu kỳ biểu đồ tài chính">
            {(
              [
                ['day', 'Ngày'],
                ['week', 'Tuần'],
                ['month', 'Tháng'],
              ] as const
            ).map(([val, label]) => (
              <Button
                key={val}
                type="button"
                size="sm"
                variant={period === val ? 'primary' : 'secondary'}
                aria-pressed={period === val}
                onClick={() => setPeriod(val)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        {financial.loading && (
          <p role="status" className={styles.sectionMessage}>
            Đang tải dữ liệu tài chính...
          </p>
        )}
        {!financial.loading && financial.error && (
          <div role="alert" className={styles.sectionError}>
            {financial.error}
          </div>
        )}
        {!financial.loading && !financial.error && financial.data && (
          <>
            <div className={styles.kpiGrid3}>
              <article
                className={`${styles.kpiCard} ${
                  (financial.data.totalShopSubsidizedShippingFee ?? 0) > 0
                    ? styles.kpiShipAlert
                    : ''
                }`}
              >
                <div className={styles.kpiLabel}>
                  <span>Phí ship trả hàng Shop phải bù</span>
                  <Truck size={18} />
                </div>
                <strong>
                  {formatCurrencyVND(financial.data.totalShopSubsidizedShippingFee)}
                </strong>
                <p>
                  Cước GHN {formatCurrencyVND(financial.data.totalGhnReturnShippingFee)} −
                  Khách chịu (Đổi ý){' '}
                  {formatCurrencyVND(financial.data.totalCustomerShippingFeeDeducted)}
                </p>
              </article>

              <article className={styles.kpiCard}>
                <div className={styles.kpiLabel}>
                  <span>Doanh thu giữ lại sau hoàn</span>
                  <CircleDollarSign size={18} />
                </div>
                <strong>{formatCurrencyVND(financial.data.netRevenueAfterRefund)}</strong>
                <p>
                  Tổng doanh thu các đơn giao thành công trong kỳ là{' '}
                  {formatCurrencyVND(financial.data.grossDeliveredRevenue)}
                </p>
              </article>

              <article className={styles.kpiCard}>
                <div className={styles.kpiLabel}>
                  <span>Tỷ lệ hoàn tiền / Doanh thu</span>
                  <Percent size={18} />
                </div>
                <strong>{pct(financial.data.refundToRevenueRatio)}</strong>
                <p>Phần trăm doanh thu phải hoàn lại cho khách</p>
              </article>
            </div>

            <div className={styles.chartBox}>
              {financialChart.items.length > 0 ? (
                <>
                  <div
                    className={styles.chartWrap}
                    onMouseLeave={() => setHoveredChartIndex(null)}
                  >
                    <svg
                      viewBox={`0 0 ${financialChart.width} ${financialChart.height}`}
                      role="img"
                      aria-label="Biểu đồ tài chính hoàn tiền và doanh thu gộp"
                    >
                      <defs>
                        <linearGradient id="returnRevenueArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#111111" stopOpacity="0.10" />
                          <stop offset="100%" stopColor="#111111" stopOpacity="0.00" />
                        </linearGradient>
                      </defs>

                      {financialChart.yTicks.map((tick, index) => (
                        <g key={index}>
                          <line
                            x1={financialChart.padLeft}
                            x2={financialChart.width - financialChart.padRight}
                            y1={tick.y}
                            y2={tick.y}
                            strokeDasharray={tick.isBaseline ? undefined : '3 3'}
                            className={
                              tick.isBaseline ? styles.gridBaseline : styles.gridLine
                            }
                          />
                          <text
                            x={financialChart.padLeft - 10}
                            y={tick.y + 3.5}
                            textAnchor="end"
                            className={styles.yAxisLabel}
                          >
                            {tick.label}
                          </text>
                        </g>
                      ))}

                      {financialChart.areaPath && (
                        <path d={financialChart.areaPath} fill="url(#returnRevenueArea)" />
                      )}

                      {hoveredChartIndex !== null &&
                        financialChart.items[hoveredChartIndex] && (
                          <g className={styles.hoverGuide}>
                            <rect
                              x={financialChart.items[hoveredChartIndex].slotX}
                              y={financialChart.padTop}
                              width={financialChart.slotWidth}
                              height={financialChart.plotHeight}
                              fill="rgba(17, 17, 17, 0.03)"
                            />
                            <line
                              x1={financialChart.items[hoveredChartIndex].centerX}
                              x2={financialChart.items[hoveredChartIndex].centerX}
                              y1={financialChart.padTop}
                              y2={financialChart.baselineY}
                              stroke="rgba(17, 17, 17, 0.25)"
                              strokeDasharray="3 3"
                            />
                          </g>
                        )}

                      {financialChart.items.map((item, idx) => (
                        <g key={item.point.label}>
                          <rect
                            x={item.refundX}
                            y={item.refundY}
                            width={financialChart.barWidth}
                            height={Math.max(item.refundH, 0)}
                            rx="2"
                            fill="#C5A059"
                          />
                          <rect
                            x={item.shipX}
                            y={item.shipY}
                            width={financialChart.barWidth}
                            height={Math.max(item.shipH, 0)}
                            rx="2"
                            fill="#E67E22"
                          />
                          {(financialChart.items.length <= 12 ||
                            idx % Math.ceil(financialChart.items.length / 10) === 0) && (
                            <text
                              x={item.centerX}
                              y={financialChart.height - 10}
                              textAnchor="middle"
                              className={styles.axisLabel}
                            >
                              {item.formattedLabel}
                            </text>
                          )}
                        </g>
                      ))}

                      {financialChart.linePath && (
                        <path
                          d={financialChart.linePath}
                          fill="none"
                          stroke="#1f2937"
                          strokeWidth="2"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      )}

                      {financialChart.items.map((item, idx) => {
                        const isHovered = hoveredChartIndex === idx;
                        const hasRevenue = (item.point.grossDeliveredRevenue ?? 0) > 0;
                        if (!hasRevenue && !isHovered) return null;
                        return (
                          <circle
                            key={`dot-${item.point.label}`}
                            cx={item.centerX}
                            cy={item.lineY}
                            r={isHovered ? 5 : 3.5}
                            fill="#FFFFFF"
                            stroke="#1f2937"
                            strokeWidth="2"
                          />
                        );
                      })}

                      {financialChart.items.map((item, idx) => (
                        <rect
                          key={`hit-${item.point.label}`}
                          x={item.slotX}
                          y={financialChart.padTop}
                          width={financialChart.slotWidth}
                          height={financialChart.plotHeight}
                          fill="transparent"
                          className={styles.chartHitArea}
                          onMouseEnter={() => setHoveredChartIndex(idx)}
                        />
                      ))}
                    </svg>

                    {hoveredChartIndex !== null &&
                      financialChart.items[hoveredChartIndex] && (() => {
                        const active = financialChart.items[hoveredChartIndex];
                        const leftPct = (active.centerX / financialChart.width) * 100;
                        const alignRight = leftPct > 72;
                        const alignLeft = leftPct < 24;
                        return (
                          <div
                            className={`${styles.chartTooltip} ${
                              alignRight
                                ? styles.chartTooltipRight
                                : alignLeft
                                  ? styles.chartTooltipLeft
                                  : ''
                            }`}
                            style={{ left: `${leftPct}%` }}
                          >
                            <div className={styles.chartTooltipTitle}>
                              {active.point.label}
                            </div>
                            <div className={styles.chartTooltipRow}>
                              <span>Tiền bán được</span>
                              <strong>
                                {formatCurrencyVND(active.point.grossDeliveredRevenue)}
                              </strong>
                            </div>
                            <div className={styles.chartTooltipRow}>
                              <span>Tiền đã hoàn</span>
                              <strong>{formatCurrencyVND(active.point.refundAmount)}</strong>
                            </div>
                            <div className={styles.chartTooltipRow}>
                              <span>Phí ship Shop bù</span>
                              <strong>
                                {formatCurrencyVND(active.point.shopSubsidizedShippingFee)}
                              </strong>
                            </div>
                            <div className={styles.chartTooltipRow}>
                              <span>Số phiếu hoàn</span>
                              <strong>{num(active.point.refundedRequestCount)} phiếu</strong>
                            </div>
                          </div>
                        );
                      })()}
                  </div>

                  <div className={styles.chartLegend}>
                    <span className={styles.legendItem}>
                      <span className={styles.swatch} style={{ background: '#C5A059' }} />
                      Tiền đã hoàn cho khách
                    </span>
                    <span className={styles.legendItem}>
                      <span className={styles.swatch} style={{ background: '#E67E22' }} />
                      Phí ship Shop phải bù
                    </span>
                    <span className={styles.legendItem}>
                      <span
                        className={styles.swatchLine}
                        style={{ background: '#111111' }}
                      />
                      Tiền bán được (đơn đã giao)
                    </span>
                  </div>
                </>
              ) : (
                <p className={styles.sectionMessage}>
                  Chưa có dữ liệu tài chính trong khoảng thời gian này.
                </p>
              )}
            </div>
          </>
        )}
      </section>

      {/* 3. REASONS & DISCREPANCY */}
      <section className={styles.section} aria-labelledby="return-reasons-heading">
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleWrap}>
            <RotateCcw size={18} className={styles.sectionIcon} />
            <div>
              <h2 id="return-reasons-heading">
                Lý do Trả hàng &amp; Độ lệch Kiểm định
              </h2>
              <p>Phân bổ 3 nhóm lý do trả hàng và chất lượng kiểm định kho</p>
            </div>
          </div>
        </div>

        {reasons.loading && (
          <p role="status" className={styles.sectionMessage}>
            Đang tải thống kê lý do trả hàng...
          </p>
        )}
        {!reasons.loading && reasons.error && (
          <div role="alert" className={styles.sectionError}>
            {reasons.error}
          </div>
        )}
        {!reasons.loading && !reasons.error && reasons.data && (
          <div className={styles.reasonsGrid}>
            <div className={styles.donutBlock}>
              <div className={styles.donutWrap}>
                <svg width="190" height="190" viewBox="0 0 180 180" role="img" aria-label="Biểu đồ tỷ lệ lý do trả hàng">
                  <circle
                    cx="90"
                    cy="90"
                    r={reasonDonut.radius}
                    fill="none"
                    stroke="#EBEBEB"
                    strokeWidth="24"
                  />
                  {reasonDonut.total > 0 &&
                    reasonDonut.segments.map((seg, idx) => (
                      <circle
                        key={seg.reason || seg.reasonDisplayName || idx}
                        cx="90"
                        cy="90"
                        r={reasonDonut.radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="24"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                        transform="rotate(-90 90 90)"
                      >
                        <title>
                          {seg.reasonDisplayName}: {num(seg.requestCount)} phiếu (
                          {pct(seg.percentage)})
                        </title>
                      </circle>
                    ))}
                  <text
                    x="90"
                    y="86"
                    textAnchor="middle"
                    fontSize="22"
                    fontWeight="700"
                    fill="#111111"
                  >
                    {num(reasonDonut.total)}
                  </text>
                  <text x="90" y="106" textAnchor="middle" fontSize="12" fill="#888888">
                    phiếu
                  </text>
                </svg>
              </div>

              <table className={styles.donutTable}>
                <thead>
                  <tr>
                    <th>Lý do</th>
                    <th>Số phiếu</th>
                    <th>Tỷ lệ</th>
                    <th>Tiền đã hoàn</th>
                  </tr>
                </thead>
                <tbody>
                  {(reasons.data.reasons ?? []).map((item, idx) => (
                    <tr key={item.reason || item.reasonDisplayName || idx}>
                      <td>
                        <span className={styles.legendItem}>
                          <span
                            className={styles.swatch}
                            style={{
                              background: getReasonColor(
                                item.reason,
                                item.reasonDisplayName,
                                idx
                              ),
                            }}
                          />
                          {item.reasonDisplayName}
                        </span>
                      </td>
                      <td>{num(item.requestCount)}</td>
                      <td>{pct(item.percentage)}</td>
                      <td>
                        {formatCurrencyVND(item.totalRefundAmount)}
                        <span className={styles.subMuted}>
                          từ {num(item.refundedCount)} phiếu
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={styles.discrepancyGrid}>
              <article className={styles.discrepancyCard}>
                <span>Đề xuất chuyển sang Đổi ý</span>
                <strong>
                  {num(reasons.data.pendingReclassifyToChangeOfMindCount)}
                </strong>
                <p>Khách báo lỗi nhưng kho kiểm không thấy lỗi</p>
              </article>
              <article className={styles.discrepancyCard}>
                <span>Chấp nhận trả 1 phần</span>
                <strong>{num(reasons.data.partialAcceptanceCount)}</strong>
                <p>Phiếu được kho chấp nhận hoàn một phần số lượng</p>
              </article>
              <article className={styles.discrepancyCard}>
                <span>Từ chối sau kiểm kho</span>
                <strong>{num(reasons.data.rejectedAfterInspectionCount)}</strong>
                <p>Không đạt điều kiện sau khi hàng đã về kho</p>
              </article>
              <article className={styles.discrepancyCard}>
                <span>Từ chối trước kiểm kho</span>
                <strong>{num(reasons.data.rejectedBeforeInspectionCount)}</strong>
                <p>Từ chối ngay khâu duyệt hoặc quá hạn bàn giao</p>
              </article>
            </div>
          </div>
        )}
      </section>

      {/* 4. PRODUCTS & INVENTORY RECOVERY */}
      <section className={styles.section} aria-labelledby="return-products-heading">
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleWrap}>
            <PackageSearch size={18} className={styles.sectionIcon} />
            <div>
              <h2 id="return-products-heading">
                Sản phẩm / Biến thể bị trả nhiều &amp; Thu hồi Tồn kho
              </h2>
            </div>
          </div>
        </div>

        {products.loading && (
          <p role="status" className={styles.sectionMessage}>
            Đang tải thống kê sản phẩm trả hàng...
          </p>
        )}
        {!products.loading && products.error && (
          <div role="alert" className={styles.sectionError}>
            {products.error}
          </div>
        )}
        {!products.loading && !products.error && products.data && (
          <>
            {(() => {
              const accepted = products.data.totalAcceptedUnits || 0;
              const restockedPct = accepted
                ? ((products.data.totalRestockedUnits ?? 0) / accepted) * 100
                : 0;
              const writeOffPct = accepted
                ? ((products.data.confirmedWriteOffUnits ?? 0) / accepted) * 100
                : 0;
              const pendingPct = accepted
                ? ((products.data.pendingRestockUnits ?? 0) / accepted) * 100
                : 0;

              return (
                <div className={styles.recoverySection}>
                  <div className={styles.recoveryHeader}>
                    <div>
                      <div className={styles.recoveryTitle}>
                        Tình trạng xử lý hàng trả về kho
                      </div>
                      <div className={styles.recoverySub}>
                        Khách yêu cầu trả{' '}
                        <strong>{num(products.data.totalRequestedUnits)} chiếc</strong>{' '}
                        &rarr; Kho đã chấp nhận hoàn{' '}
                        <strong>{num(accepted)} chiếc</strong>
                      </div>
                    </div>
                    <div className={styles.recoveryBadge}>
                      <span>Tỷ lệ nhập kho bán lại</span>
                      <strong>{pct(products.data.restockRecoveryRate)}</strong>
                    </div>
                  </div>

                  <div className={styles.kpiGrid3}>
                    <article className={styles.kpiCard}>
                      <div className={styles.kpiLabel}>
                        <span>Đã nhập kho bán lại</span>
                        <CheckCircle2 size={18} className={styles.iconSuccess} />
                      </div>
                      <strong>{num(products.data.totalRestockedUnits)} chiếc</strong>
                      <p>{pct(restockedPct)} đã chấp nhận</p>
                    </article>

                    <article className={styles.kpiCard}>
                      <div className={styles.kpiLabel}>
                        <span>Chờ kho phân loại</span>
                        <Clock size={18} className={styles.iconWarning} />
                      </div>
                      <strong>{num(products.data.pendingRestockUnits)} chiếc</strong>
                      <p>{pct(pendingPct)} đã chấp nhận</p>
                    </article>

                    <article className={styles.kpiCard}>
                      <div className={styles.kpiLabel}>
                        <span>Hàng hỏng / Bỏ đi</span>
                        <AlertTriangle size={18} className={styles.iconDanger} />
                      </div>
                      <strong>{num(products.data.confirmedWriteOffUnits)} chiếc</strong>
                      <p>
                        Thiệt hại ước tính:{' '}
                        {formatCurrencyVND(products.data.estimatedWriteOffValue)}
                      </p>
                    </article>
                  </div>

                  {accepted > 0 && <div className={styles.stackedTrack} aria-label="Phân bổ thu hồi tồn kho">
                    <div
                      className={styles.stackedRestocked}
                      style={{ width: `${restockedPct}%` }}
                      title={`Đã nhập kho bán lại: ${num(
                        products.data.totalRestockedUnits
                      )} chiếc`}
                    />
                    <div
                      className={styles.stackedPending}
                      style={{ width: `${pendingPct}%` }}
                      title={`Chờ kho phân loại: ${num(
                        products.data.pendingRestockUnits
                      )} chiếc`}
                    />
                    <div
                      className={styles.stackedWriteOff}
                      style={{ width: `${writeOffPct}%` }}
                      title={`Hàng hỏng / Bỏ đi: ${num(
                        products.data.confirmedWriteOffUnits
                      )} chiếc`}
                    />
                  </div>}
                </div>
              );
            })()}

            <div className={styles.controlRow}>
              <span className={styles.backlogTitle}>Top biến thể bị trả nhiều nhất</span>
              <div className={styles.controlSelect}>
                <Select
                  aria-label="Số biến thể hiển thị"
                  value={String(topLimit)}
                  onChange={(e) => setTopLimit(Number(e.target.value))}
                  options={[
                    { value: '5', label: 'Top 5' },
                    { value: '10', label: 'Top 10' },
                    { value: '20', label: 'Top 20' },
                  ]}
                />
              </div>
            </div>

            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Sản phẩm &amp; Biến thể</th>
                    <th className={styles.numCell}>Số phiếu / Số chiếc trả</th>
                    <th className={styles.numCell}>Tỷ lệ trả biến thể</th>
                    <th>Lý do chính</th>
                    <th className={styles.numCell}>Tiền hàng hoàn</th>
                  </tr>
                </thead>
                <tbody>
                  {(products.data.topReturnedVariants ?? []).length > 0 ? (
                    (products.data.topReturnedVariants ?? []).map((v, idx) => (
                      <tr key={`${v.productId}-${v.variantId ?? v.sku ?? idx}`}>
                        <td>
                          <Link
                            to={`/products/${v.productId}`}
                            className={styles.productLink}
                          >
                            {v.productName}
                          </Link>
                          <div className={styles.variantTags}>
                            {v.color && (
                              <span className={styles.variantChip}>{v.color}</span>
                            )}
                            {v.size && (
                              <span className={styles.variantChip}>Size {v.size}</span>
                            )}
                            {v.sku && (
                              <span className={styles.variantChip}>SKU: {v.sku}</span>
                            )}
                          </div>
                        </td>
                        <td className={styles.numCell}>
                          {num(v.returnRequestCount)} phiếu · {num(v.returnedUnits)} chiếc
                        </td>
                        <td className={styles.numCell}>
                          <span
                            className={
                              (v.variantReturnRate ?? 0) >= 20
                                ? styles.rateDanger
                                : undefined
                            }
                          >
                            {pct(v.variantReturnRate)}
                          </span>
                          <span className={styles.subMuted}>
                            {num(v.returnedUnits)} / {num(v.soldUnitsInPeriod)} đã giao
                          </span>
                        </td>
                        <td>
                          {v.topReason ? (
                            <span className={styles.reasonChip}>
                              {RETURN_REASON_META[v.topReason]?.label ?? v.topReason}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className={styles.numCell}>
                          {formatCurrencyVND(v.totalItemRefundAmount)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className={styles.sectionMessage}>
                        Chưa có dữ liệu biến thể trả hàng trong kỳ.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* 5. SLA PERFORMANCE & FUNNEL */}
      <section className={styles.section} aria-labelledby="return-sla-heading">
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleWrap}>
            <AlarmClock size={18} className={styles.sectionIcon} />
            <div>
              <h2 id="return-sla-heading">
                Phễu Trạng thái &amp; Hiệu suất SLA 2 ngày làm việc
              </h2>
              <p>Tốc độ xử lý trung bình từng khâu và phân bổ hồ sơ theo trạng thái</p>
            </div>
          </div>
        </div>

        {sla.loading && (
          <p role="status" className={styles.sectionMessage}>
            Đang tải hiệu suất SLA...
          </p>
        )}
        {!sla.loading && sla.error && (
          <div role="alert" className={styles.sectionError}>
            {sla.error}
          </div>
        )}
        {!sla.loading && !sla.error && sla.data && (
          <>
            <div className={styles.slaTop}>
              <div className={styles.gaugeCard}>
                <svg
                  width="150"
                  height="150"
                  viewBox="0 0 150 150"
                  role="img"
                  aria-label={`Tỷ lệ đạt SLA ${pct(sla.data.slaComplianceRate)}`}
                >
                  <circle
                    cx="75"
                    cy="75"
                    r={slaGauge.radius}
                    fill="none"
                    stroke="#EBEBEB"
                    strokeWidth="14"
                  />
                  <circle
                    cx="75"
                    cy="75"
                    r={slaGauge.radius}
                    fill="none"
                    stroke={slaGauge.color}
                    strokeWidth="14"
                    strokeDasharray={`${slaGauge.dash} ${slaGauge.circumference}`}
                    transform="rotate(-90 75 75)"
                  />
                  <text
                    x="75"
                    y="72"
                    textAnchor="middle"
                    fontSize="20"
                    fontWeight="700"
                    fill="#111111"
                  >
                    {slaGauge.rate.toFixed(1)}%
                  </text>
                  <text x="75" y="92" textAnchor="middle" fontSize="11" fill="#555555">
                    Đạt SLA 2 ngày
                  </text>
                </svg>

                <div className={styles.gaugeStats}>
                  <span>
                    {num(sla.data.totalSlaBreachedRequests)} /{' '}
                    {num(sla.data.totalRequests)} phiếu vi phạm SLA
                  </span>
                  <span>Đang trễ hiện tại: {num(sla.data.currentlyOverdueCount)}</span>
                  <span>Gia hạn bàn giao: {num(sla.data.handoverExtendedCount)} lần</span>
                </div>
              </div>

              <div className={styles.timeline5}>
                <div className={styles.timelineStep}>
                  <span>1. CSKH duyệt</span>
                  <strong>{hoursLabel(sla.data.avgApprovalHours)}</strong>
                  <div
                    className={`${styles.slaBreachNote} ${
                      (sla.data.breachedApprovalSlaCount ?? 0) > 0
                        ? styles.slaBreachHot
                        : ''
                    }`}
                  >
                    Trễ SLA: {num(sla.data.breachedApprovalSlaCount)}
                  </div>
                </div>

                <div className={styles.timelineStep}>
                  <span>2. GHN lấy &amp; giao về kho</span>
                  <strong>{hoursLabel(sla.data.avgReturnDeliveryHours)}</strong>
                  <div className={styles.slaBreachNote}>Vận chuyển chiều về</div>
                </div>

                <div className={styles.timelineStep}>
                  <span>3. Kho kiểm định</span>
                  <strong>{hoursLabel(sla.data.avgInspectionHours)}</strong>
                  <div
                    className={`${styles.slaBreachNote} ${
                      (sla.data.breachedInspectionSlaCount ?? 0) > 0
                        ? styles.slaBreachHot
                        : ''
                    }`}
                  >
                    Trễ SLA: {num(sla.data.breachedInspectionSlaCount)}
                  </div>
                </div>

                <div className={styles.timelineStep}>
                  <span>4. Kế toán hoàn tiền</span>
                  <strong>{hoursLabel(sla.data.avgRefundExecutionHours)}</strong>
                  <div
                    className={`${styles.slaBreachNote} ${
                      (sla.data.breachedRefundSlaCount ?? 0) > 0
                        ? styles.slaBreachHot
                        : ''
                    }`}
                  >
                    Trễ SLA: {num(sla.data.breachedRefundSlaCount)}
                  </div>
                </div>

                <div className={`${styles.timelineStep} ${styles.timelineStepEnd}`}>
                  <span>5. Tổng vòng đời khép kín</span>
                  <strong>{hoursLabel(sla.data.avgEndToEndResolutionHours)}</strong>
                  <div className={styles.slaBreachNote}>Từ lúc tạo đến hoàn tất</div>
                </div>
              </div>
            </div>

            <div className={styles.funnelList}>
              <div className={styles.funnelHeader}>
                <h3 className={styles.funnelTitle}>
                  Trạng thái hiện tại của {num(sla.data.totalRequests)} phiếu phát sinh
                  trong kỳ
                </h3>
                <span className={styles.funnelNote}>
                  Tỷ lệ % tính trên tổng {num(sla.data.totalRequests)} phiếu trong kỳ
                </span>
              </div>
              {(sla.data.statusBreakdown ?? []).map((row) => (
                <div key={row.status} className={styles.funnelRow}>
                  <span>{row.displayName}</span>
                  <div className={styles.funnelTrack}>
                    <div
                      className={styles.funnelFill}
                      style={{
                        width: `${Math.min(100, Math.max(0, row.percentage ?? 0))}%`,
                        background:
                          STATUS_BAR_COLORS[row.status] ?? 'var(--color-accent-gold)',
                      }}
                    />
                  </div>
                  <span className={styles.funnelCount}>
                    <strong>{num(row.count)}</strong> / {num(sla.data?.totalRequests)}{' '}
                    phiếu ({pct(row.percentage)})
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* 6. CUSTOMER RISKS — ADMIN ONLY */}
      {isAdmin && (
        <section className={styles.section} aria-labelledby="return-risks-heading">
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleWrap}>
              <ShieldAlert size={18} className={styles.sectionIcon} />
              <h2 id="return-risks-heading">Cảnh báo khách hàng trả hàng bất thường</h2>
              <MetricInfo>Theo dõi tài khoản có tần suất trả hàng hoặc lệch kiểm định cao. Kho cần quay video cận cảnh khi kiểm định hàng hoàn của các tài khoản này. Hệ thống không tự động khóa tài khoản.</MetricInfo>
            </div>
            <div className={styles.riskToolbar}>
              {customerRisks.data && <span className={styles.riskCount}>{num(customerRisks.data.flaggedCustomerCount)} tài khoản cần lưu ý</span>}
              <Select aria-label="Số phiếu trả tối thiểu" value={String(minReturns)}
                onChange={event => setMinReturns(Number(event.target.value))}
                options={[2, 3, 5].map(value => ({ value: String(value), label: 'Từ ' + value + ' phiếu trả' }))} />
            </div>
          </div>
          {customerRisks.loading && (
            <p role="status" className={styles.sectionMessage}>
              Đang tải danh sách cảnh báo khách hàng...
            </p>
          )}
          {!customerRisks.loading && customerRisks.error && (
            <div role="alert" className={styles.sectionError}>
              {customerRisks.error}
            </div>
          )}
          {!customerRisks.loading && !customerRisks.error && customerRisks.data && (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Khách hàng</th>
                    <th className={styles.numCell}>Tần suất trả</th>
                    <th className={styles.numCell}>Tỷ lệ trả cá nhân</th>
                    <th>Chi tiết các phiếu trả</th>
                    <th className={styles.numCell}>Tổng tiền đã hoàn</th>
                  </tr>
                </thead>
                <tbody>
                  {(customerRisks.data.customers ?? []).length > 0 ? (
                    (customerRisks.data.customers ?? []).map((cust) => {
                      const highRisk = (cust.personalReturnRate ?? 0) >= 50;
                      return (
                        <tr key={cust.userId}>
                          <td>
                            <div className="font-semibold text-content-primary">
                              {cust.fullName || cust.username}{' '}
                              <span className="text-xs font-normal text-content-muted">
                                ({cust.username})
                              </span>
                            </div>
                            <span className={styles.subMuted}>
                              {[cust.phone, cust.email].filter(Boolean).join(' · ') ||
                                'Chưa có thông tin liên hệ'}
                            </span>
                          </td>
                          <td className={styles.numCell}>
                            {num(cust.totalReturnRequests)} phiếu /{' '}
                            {num(cust.deliveredOrderCount)} đơn đã giao
                          </td>
                          <td className={styles.numCell}>
                            <span className={highRisk ? styles.rateDanger : undefined}>
                              {pct(cust.personalReturnRate)}
                            </span>
                            <div className={styles.rateTrack}>
                              <div
                                className={`${styles.rateBar} ${
                                  highRisk ? styles.rateBarDanger : ''
                                }`}
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(0, cust.personalReturnRate ?? 0)
                                  )}%`,
                                }}
                              />
                            </div>
                          </td>
                          <td>
                            <div className={styles.signalBadges}>
                              <Badge
                                variant="warning"
                                title="Khách báo sản phẩm lỗi nhưng kho kiểm không thấy lỗi"
                              >
                                Báo lỗi không đúng: {num(cust.discrepancyCount)}
                              </Badge>
                              <Badge
                                variant="error"
                                title="Số phiếu trả hàng bị shop từ chối"
                              >
                                Bị từ chối: {num(cust.rejectedRequestCount)}
                              </Badge>
                              <Badge
                                variant="default"
                                title="Số phiếu khách hàng tự hủy"
                              >
                                Khách tự hủy: {num(cust.cancelledRequestCount)}
                              </Badge>
                              <Badge
                                variant="success"
                                title="Số phiếu đã được hoàn tiền thành công"
                              >
                                Đã hoàn tiền: {num(cust.refundedRequestCount)}
                              </Badge>
                            </div>
                          </td>
                          <td className={styles.numCell}>
                            {formatCurrencyVND(cust.totalRefundedAmount)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className={styles.sectionMessage}>
                        Không có tài khoản nào vượt ngưỡng trong khoảng thời gian này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
