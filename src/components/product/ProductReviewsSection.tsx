import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  MoreHorizontal,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { reviewService } from '../../services/reviewService';
import {
  ProductReviewResponse,
  ReviewReportReason,
  ReviewSummaryResponse,
} from '../../types/review';
import { cn } from '../../utils/cn';
import { extractErrorMessage } from '../../utils/format';
import { Button, Modal, Radio } from '../ui';

const REPORTED_REVIEWS_STORAGE_KEY = 'fashion_reported_review_ids';

const REPORT_REASONS: Array<{ value: ReviewReportReason; label: string }> = [
  { value: 'SPAM', label: 'Spam / Quảng cáo' },
  { value: 'OFFENSIVE', label: 'Ngôn từ phản cảm, xúc phạm' },
  { value: 'IRRELEVANT', label: 'Nội dung không liên quan sản phẩm' },
  { value: 'FALSE_INFO', label: 'Thông tin sai sự thật / Gây hiểu lầm' },
  { value: 'OTHER', label: 'Khác' },
];

function loadReportedReviewIds(): Set<number> {
  try {
    const raw = localStorage.getItem(REPORTED_REVIEWS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.map(Number).filter(Number.isFinite));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function saveReportedReviewIds(ids: Set<number>): void {
  try {
    localStorage.setItem(REPORTED_REVIEWS_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

interface ProductReviewsSectionProps {
  productId: number;
  onSummaryChange?: (summary: ReviewSummaryResponse) => void;
}

const PAGE_SIZE = 5;

const SORT_OPTIONS = [
  { value: 'createdAt,desc', label: 'Mới nhất' },
  { value: 'createdAt,asc', label: 'Cũ nhất' },
  { value: 'rating,desc', label: 'Số sao cao nhất' },
  { value: 'rating,asc', label: 'Số sao thấp nhất' },
] as const;

function formatDateVN(dateStr?: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

function isEditedReview(createdAt?: string, updatedAt?: string): boolean {
  if (!createdAt || !updatedAt) return false;
  const created = new Date(createdAt).getTime();
  const updated = new Date(updatedAt).getTime();
  if (Number.isNaN(created) || Number.isNaN(updated)) return false;
  return updated - created > 5000;
}

function resolveFitBadge(fitRating?: string | number | null): string | null {
  if (fitRating == null || fitRating === '') return null;
  const normalized = String(fitRating).trim().toUpperCase();
  if (normalized === '1' || normalized === 'CHẬT' || normalized === 'CHAT') return 'CHẬT';
  if (normalized === '2' || normalized === 'ĐÚNG KÍCH CỠ' || normalized === 'DUNG KICH CO') {
    return 'ĐÚNG KÍCH CỠ';
  }
  if (normalized === '3' || normalized === 'HƠI RỘNG' || normalized === 'HOI RONG') {
    return 'HƠI RỘNG';
  }
  return normalized;
}

function getReviewerDisplayName(review: ProductReviewResponse): string {
  const full = review.fullName?.trim();
  if (full) return full;
  const uname = review.userName?.trim();
  if (uname) return uname;
  return `Khách hàng #${review.userId}`;
}

function getAvatarInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'K';
  const parts = trimmed.split(/\s+/);
  const firstWord = parts[0];
  return (firstWord.charAt(0) || 'K').toUpperCase();
}

function StarRow({
  rating,
  size = 14,
  className = '',
}: {
  rating: number;
  size?: number;
  className?: string;
}) {
  const rounded = Math.round(rating);
  return (
    <div className={cn('inline-flex items-center gap-0.5', className)} aria-label={`${rating} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= rounded;
        return (
          <Star
            key={star}
            size={size}
            className={filled ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-[#CCCCCC]'}
          />
        );
      })}
    </div>
  );
}

export default function ProductReviewsSection({
  productId,
  onSummaryChange,
}: ProductReviewsSectionProps) {
  const { user } = useAuth();

  const [summary, setSummary] = useState<ReviewSummaryResponse>({
    averageRating: 0,
    totalReviews: 0,
    countByStar: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });
  const [reviews, setReviews] = useState<ProductReviewResponse[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedStar, setSelectedStar] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<string>('createdAt,desc');
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');

  // Trạng thái Lightbox xem ảnh thực tế
  const [lightboxState, setLightboxState] = useState<{
    review: ProductReviewResponse;
    activeIndex: number;
  } | null>(null);

  // Trạng thái Báo cáo đánh giá (Menu "..." + Hộp thoại Báo cáo + Toast + localStorage)
  const [reportedIds, setReportedIds] = useState<Set<number>>(() => loadReportedReviewIds());
  const [openMenuReviewId, setOpenMenuReviewId] = useState<number | null>(null);
  const [reportingReview, setReportingReview] = useState<ProductReviewResponse | null>(null);
  const [reportReason, setReportReason] = useState<ReviewReportReason | null>(null);
  const [reportNote, setReportNote] = useState<string>('');
  const [reportSubmitting, setReportSubmitting] = useState<boolean>(false);
  const [reportError, setReportError] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (openMenuReviewId === null) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuReviewId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenuReviewId]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const openReportDialog = (review: ProductReviewResponse) => {
    setOpenMenuReviewId(null);
    setReportingReview(review);
    setReportReason(null);
    setReportNote('');
    setReportError('');
  };

  const closeReportDialog = () => {
    if (reportSubmitting) return;
    setReportingReview(null);
    setReportReason(null);
    setReportNote('');
    setReportError('');
  };

  const isReportSubmitDisabled =
    !reportReason ||
    (reportReason === 'OTHER' && reportNote.trim().length === 0) ||
    reportSubmitting;

  const handleSubmitReport = async () => {
    if (!reportingReview || !reportReason || isReportSubmitDisabled) return;
    setReportSubmitting(true);
    setReportError('');
    try {
      await reviewService.reportReview(reportingReview.id, {
        reason: reportReason,
        note: reportReason === 'OTHER' ? reportNote.trim() : undefined,
      });
      setReportedIds((prev) => {
        const next = new Set(prev);
        next.add(reportingReview.id);
        saveReportedReviewIds(next);
        return next;
      });
      setReportingReview(null);
      setReportReason(null);
      setReportNote('');
      setToastMessage('Đã gửi báo cáo đánh giá. Cảm ơn bạn đã phản hồi!');
    } catch (err) {
      setReportError(extractErrorMessage(err, 'Không thể gửi báo cáo. Vui lòng thử lại.'));
    } finally {
      setReportSubmitting(false);
    }
  };

  const loadSummary = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await reviewService.getProductReviewSummary(productId, signal);
        if (res.data) {
          setSummary(res.data);
          onSummaryChange?.(res.data);
        }
      } catch {
        /* Giữ nguyên thống kê hiện tại nếu lỗi tạm thời */
      }
    },
    [productId, onSummaryChange]
  );

  const loadReviews = useCallback(
    async (page: number, rating: number | null, sort: string, signal?: AbortSignal) => {
      setLoading(true);
      setListError('');
      try {
        const res = await reviewService.getProductReviews(
          productId,
          { page, size: PAGE_SIZE, rating, sort },
          signal
        );
        if (res.data) {
          const content = res.data.content || [];
          const nestedPage = (
            res.data as unknown as {
              page?: { totalElements?: number; totalPages?: number; number?: number; size?: number };
            }
          ).page;
          const resolvedTotalElements =
            res.data.totalElements ?? nestedPage?.totalElements ?? content.length;
          const resolvedTotalPages =
            res.data.totalPages ??
            nestedPage?.totalPages ??
            (resolvedTotalElements > 0 ? Math.ceil(resolvedTotalElements / PAGE_SIZE) : 0);
          const resolvedPageNumber = res.data.number ?? nestedPage?.number ?? page;

          setReviews(content);
          setTotalElements(resolvedTotalElements);
          setTotalPages(resolvedTotalPages);
          setCurrentPage(resolvedPageNumber);
        }
      } catch {
        if (!signal?.aborted) {
          setListError('Không thể tải danh sách đánh giá. Vui lòng thử lại.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [productId]
  );

  useEffect(() => {
    setSelectedStar(null);
    setCurrentPage(0);
    setSortBy('createdAt,desc');
  }, [productId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadSummary(controller.signal);
    return () => controller.abort();
  }, [loadSummary]);

  useEffect(() => {
    const controller = new AbortController();
    void loadReviews(currentPage, selectedStar, sortBy, controller.signal);
    return () => controller.abort();
  }, [loadReviews, currentPage, selectedStar, sortBy]);

  const starDistribution = useMemo(() => {
    const total = summary.totalReviews || 0;
    return [5, 4, 3, 2, 1].map((star) => {
      const count = summary.countByStar?.[star] ?? 0;
      const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
      return { star, count, percentage };
    });
  }, [summary]);

  const startItemIndex = totalElements === 0 ? 0 : currentPage * PAGE_SIZE + 1;
  const endItemIndex = Math.min(totalElements, (currentPage + 1) * PAGE_SIZE);

  return (
    <section
      id="product-reviews-section"
      className="mt-16 border-t border-line-light pt-12"
      aria-labelledby="product-reviews-heading"
    >
      {/* Tiêu đề phân khu ĐÁNH GIÁ SẢN PHẨM */}
      <div className="mb-6">
        <h2
          id="product-reviews-heading"
          className="text-xl font-bold uppercase tracking-wider text-content-primary"
        >
          ĐÁNH GIÁ SẢN PHẨM
        </h2>
        <div className="mt-2 h-0.5 w-10 bg-primary" />
        <p className="mt-3 text-sm text-content-secondary">
          Nhận xét thực tế từ khách hàng đã mua và trải nghiệm sản phẩm.
        </p>
      </div>

      {/* Bố cục 2 cột: Cột trái (Điểm trung bình + Thống kê số sao & phần trăm bên dưới) | Cột phải (Bộ lọc & Danh sách Comments) */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Cột trái: Điểm trung bình ở trên & Thống kê số sao, phần trăm ở dưới */}
        <aside className="border border-line-light bg-surface p-6 md:p-7 lg:col-span-4 lg:sticky lg:top-24">
          {/* Điểm trung bình */}
          <div className="flex flex-col items-center justify-center border-b border-line-light pb-6 text-center">
            <div className="flex items-baseline gap-1">
              <span className="text-[44px] font-bold leading-none text-content-primary">
                {Number(summary.averageRating || 0).toFixed(1)}
              </span>
              <span className="text-lg font-medium text-content-muted">/5</span>
            </div>
            <StarRow rating={summary.averageRating || 0} size={16} className="mt-2.5" />
            <p className="mt-2 text-xs text-content-secondary">
              {summary.totalReviews || 0} lượt đánh giá
            </p>
          </div>

          {/* Thống kê số sao và phần trăm ngay bên dưới điểm trung bình */}
          <div className="mt-6 flex flex-col gap-3">
            {starDistribution.map(({ star, count, percentage }) => {
              const isSelected = selectedStar === star;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() => {
                    setSelectedStar((prev) => (prev === star ? null : star));
                    setCurrentPage(0);
                  }}
                  title={`Lọc đánh giá ${star} sao (${count} đánh giá)`}
                  className={cn(
                    'group flex w-full items-center gap-3 rounded-sm px-1.5 py-1 text-left text-xs transition-colors',
                    isSelected ? 'bg-primary/5 font-semibold' : 'hover:bg-black/[0.03]'
                  )}
                >
                  <span className="w-11 shrink-0 text-content-secondary group-hover:text-content-primary">
                    {star} sao
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden bg-[#E2E2E2]">
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right text-content-muted">
                    {percentage}%
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Cột phải: Bộ lọc, sắp xếp và danh sách comments thay thế vào vị trí bên phải */}
        <div className="min-w-0 lg:col-span-8">
          {/* Thanh Lọc theo số sao & Sắp xếp */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line-light pb-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc theo số sao">
              <button
                type="button"
                onClick={() => {
                  setSelectedStar(null);
                  setCurrentPage(0);
                }}
                className={cn(
                  'h-9 rounded-sm border px-3.5 text-xs font-medium transition-colors',
                  selectedStar === null
                    ? 'border-primary bg-primary font-semibold text-content-inverse'
                    : 'border-line bg-surface-body text-content-primary hover:border-primary'
                )}
              >
                Tất cả ({summary.totalReviews || 0})
              </button>

              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.countByStar?.[star] ?? 0;
                const active = selectedStar === star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => {
                      setSelectedStar(star);
                      setCurrentPage(0);
                    }}
                    className={cn(
                      'inline-flex h-9 items-center gap-1 rounded-sm border px-3.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary font-semibold text-content-inverse'
                        : 'border-line bg-surface-body text-content-primary hover:border-primary'
                    )}
                  >
                    <span>
                      {star} <span className="text-amber-400">★</span>
                    </span>
                    <span className={active ? 'text-content-inverse/80' : 'text-content-muted'}>
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5">
              <label htmlFor="review-sort-select" className="text-xs font-semibold text-content-primary">
                Sắp xếp:
              </label>
              <select
                id="review-sort-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setCurrentPage(0);
                }}
                className="h-9 min-w-[150px] border border-line bg-surface-body px-3 text-xs font-medium text-content-primary outline-none transition-colors focus:border-primary"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dòng đếm số lượng hiển thị */}
          <div className="border-b border-line-light py-3 text-xs text-content-muted">
            {totalElements > 0
              ? `Hiển thị ${startItemIndex}–${endItemIndex} trên ${totalElements} đánh giá`
              : 'Chưa có đánh giá nào phù hợp bộ lọc'}
          </div>

          {/* Danh sách thẻ đánh giá (Comments) */}
          {loading ? (
            <div className="py-12 text-center text-sm text-content-secondary" role="status">
              Đang tải đánh giá sản phẩm…
            </div>
          ) : listError ? (
            <div className="py-10 text-center" role="alert">
              <p className="text-sm text-status-error">{listError}</p>
            </div>
          ) : reviews.length === 0 ? (
            <div className="py-12 text-center text-sm text-content-secondary">
              Chưa có nhận xét nào cho sản phẩm này.
            </div>
          ) : (
            <div className="divide-y divide-line-light">
              {reviews.map((review) => {
                const reviewerName = getReviewerDisplayName(review);
                const initial = getAvatarInitial(reviewerName);
                const isOwnReview = Boolean(user && review.userId === user.id);
                const fitBadge = resolveFitBadge(review.fitRating);
                const edited = isEditedReview(review.createdAt, review.updatedAt);

                return (
                  <article
                    key={review.id}
                    className="grid grid-cols-1 gap-4 py-6 sm:grid-cols-[185px_1fr] sm:gap-5"
                  >
                    {/* Cột trái của comment: Avatar + Tên + Ngày */}
                    <div className="flex items-start gap-3">
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                          isOwnReview
                            ? 'bg-primary text-content-inverse'
                            : 'border border-line-light bg-surface text-content-primary'
                        )}
                        aria-hidden="true"
                      >
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-content-primary">
                          {reviewerName}
                        </p>
                        <p className="mt-0.5 text-xs text-content-muted">
                          {formatDateVN(review.createdAt)}
                        </p>
                      </div>
                    </div>

                    {/* Cột phải của comment: Số sao, Độ vừa vặn, Nội dung, Ảnh thực tế + Nút "..." Báo cáo */}
                    <div className="flex flex-col items-start">
                      <div className="mb-2.5 flex w-full items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <StarRow rating={review.rating} size={14} />

                          {fitBadge && (
                            <span className="rounded-sm border border-line px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-content-primary">
                              {fitBadge}
                            </span>
                          )}

                          {review.verifiedPurchase && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-status-success">
                              <CheckCircle2 size={13} className="shrink-0" />
                              <span>Đã mua hàng</span>
                            </span>
                          )}

                          {review.variantInfo && (
                            <span className="text-xs text-content-muted">
                              Phân loại: {review.variantInfo}
                            </span>
                          )}

                          {isOwnReview && (
                            <span className="rounded-sm bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-content-inverse">
                              ĐÁNH GIÁ CỦA BẠN
                            </span>
                          )}
                        </div>

                        {/* Nút "..." chỉ hiện khi đã đăng nhập, đánh giá không phải của mình và chưa báo cáo trên trình duyệt này */}
                        {Boolean(user) && !isOwnReview && !reportedIds.has(review.id) && (
                          <div
                            className="relative shrink-0"
                            ref={openMenuReviewId === review.id ? menuContainerRef : undefined}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuReviewId((prev) =>
                                  prev === review.id ? null : review.id
                                )
                              }
                              aria-label="Tùy chọn đánh giá"
                              aria-expanded={openMenuReviewId === review.id}
                              className="flex h-7 w-7 items-center justify-center rounded-sm text-content-muted transition-colors hover:bg-surface hover:text-content-primary"
                            >
                              <MoreHorizontal size={16} />
                            </button>

                            {openMenuReviewId === review.id && (
                              <div
                                role="menu"
                                className="absolute right-0 top-full z-20 mt-1 min-w-[165px] rounded-sm border border-line-light bg-surface-elevated py-1 shadow-dropdown"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => openReportDialog(review)}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-content-primary transition-colors hover:bg-surface"
                                >
                                  <Flag size={13} className="text-status-error shrink-0" />
                                  <span>Báo cáo đánh giá</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {review.comment && (
                        <p className="whitespace-pre-line text-sm leading-relaxed text-content-primary">
                          {review.comment}
                        </p>
                      )}

                      {edited && (
                        <p className="mt-2 text-xs italic text-content-muted">
                          Đã chỉnh sửa {formatDateVN(review.updatedAt)}
                        </p>
                      )}

                      {review.images && review.images.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2.5">
                          {review.images.map((img, idx) => (
                            <button
                              key={img.id || `${review.id}-${idx}`}
                              type="button"
                              onClick={() => setLightboxState({ review, activeIndex: idx })}
                              className="h-[92px] w-[72px] overflow-hidden border border-line-light bg-surface transition-colors hover:border-primary"
                              aria-label={`Xem ảnh thực tế ${idx + 1} của ${reviewerName}`}
                            >
                              <img
                                src={img.imageUrl}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Thanh phân trang số ở cuối danh sách comments */}
          {totalPages > 1 && (
            <nav
              className="mt-8 flex items-center justify-center gap-1.5"
              aria-label="Phân trang đánh giá"
            >
              <button
                type="button"
                disabled={currentPage <= 0}
                onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                aria-label="Trang trước"
                className="grid h-9 w-9 place-items-center rounded-sm border border-line bg-surface-body text-content-primary transition-colors hover:border-primary disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>

              {Array.from({ length: totalPages }, (_, index) => {
                const active = index === currentPage;
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setCurrentPage(index)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'h-9 w-9 rounded-sm border text-xs font-semibold transition-colors',
                      active
                        ? 'border-primary bg-primary text-content-inverse'
                        : 'border-line bg-surface-body text-content-primary hover:border-primary'
                    )}
                  >
                    {index + 1}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={currentPage >= totalPages - 1}
                onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                aria-label="Trang tiếp theo"
                className="grid h-9 w-9 place-items-center rounded-sm border border-line bg-surface-body text-content-primary transition-colors hover:border-primary disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </div>
      </div>

      {/* Lightbox xem phóng to hình ảnh thực tế của đánh giá */}
      {lightboxState && lightboxState.review.images && lightboxState.review.images.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setLightboxState(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh thực tế đánh giá"
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-[780px] flex-col overflow-hidden rounded-modal bg-surface-elevated shadow-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxState(null)}
              aria-label="Đóng xem ảnh"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-surface-body/90 text-content-primary shadow-sm hover:bg-surface"
            >
              <X size={18} />
            </button>

            <div className="flex max-h-[68vh] min-h-[340px] items-center justify-center bg-[#F2F2F2]">
              <img
                src={
                  lightboxState.review.images[lightboxState.activeIndex]?.imageUrl ||
                  lightboxState.review.images[0].imageUrl
                }
                alt="Ảnh thực tế từ khách hàng"
                className="max-h-[68vh] w-auto max-w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line-light bg-surface-elevated p-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-content-primary">
                    {getReviewerDisplayName(lightboxState.review)}
                  </span>
                  <StarRow rating={lightboxState.review.rating} size={13} />
                  <span className="text-xs text-content-muted">
                    {formatDateVN(lightboxState.review.createdAt)}
                  </span>
                </div>
                {lightboxState.review.comment && (
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-content-secondary">
                    {lightboxState.review.comment}
                  </p>
                )}
              </div>

              {lightboxState.review.images.length > 1 && (
                <div className="flex items-center gap-2">
                  {lightboxState.review.images.map((img, idx) => (
                    <button
                      key={img.id || idx}
                      type="button"
                      onClick={() =>
                        setLightboxState((prev) =>
                          prev ? { ...prev, activeIndex: idx } : null
                        )
                      }
                      className={cn(
                        'h-14 w-12 overflow-hidden border',
                        idx === lightboxState.activeIndex
                          ? 'border-2 border-primary'
                          : 'border-line-light opacity-70 hover:opacity-100'
                      )}
                    >
                      <img src={img.imageUrl} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại Báo cáo đánh giá */}
      <Modal
        isOpen={reportingReview !== null}
        onClose={closeReportDialog}
        title="Báo cáo đánh giá"
        maxWidth="480px"
      >
        <div className="space-y-4">
          <p className="m-0 text-xs text-content-secondary">
            Vui lòng chọn lý do bạn muốn báo cáo đánh giá này:
          </p>

          <div className="flex flex-col gap-3" role="radiogroup" aria-label="Lý do báo cáo">
            {REPORT_REASONS.map((item) => (
              <Radio
                key={item.value}
                id={`report-reason-${item.value}`}
                name="review-report-reason"
                value={item.value}
                checked={reportReason === item.value}
                onChange={() => {
                  setReportReason(item.value);
                  setReportError('');
                }}
                label={item.label}
                disabled={reportSubmitting}
                className="text-sm"
              />
            ))}
          </div>

          {reportReason === 'OTHER' && (
            <div className="pt-1">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="report-review-note"
                  className="text-xs font-semibold text-content-primary"
                >
                  Mô tả
                </label>
                <span className="text-xs text-content-muted">{reportNote.length}/500</span>
              </div>
              <textarea
                id="report-review-note"
                rows={4}
                maxLength={500}
                value={reportNote}
                onChange={(e) => {
                  setReportNote(e.target.value.slice(0, 500));
                  setReportError('');
                }}
                disabled={reportSubmitting}
                placeholder="Chia sẻ thêm chi tiết về vấn đề này"
                className="w-full rounded-sm border border-line bg-surface-body p-3 text-sm text-content-primary outline-none transition-colors focus:border-primary"
              />
            </div>
          )}

          {reportError && (
            <p className="m-0 text-xs text-status-error" role="alert">
              {reportError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-line-light pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={reportSubmitting}
              onClick={closeReportDialog}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={reportSubmitting}
              disabled={isReportSubmitDisabled}
              onClick={() => void handleSubmitReport()}
            >
              Báo cáo
            </Button>
          </div>
        </div>
      </Modal>

      {/* Toast thông báo gửi báo cáo thành công */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-sm bg-primary px-4 py-3 text-xs font-semibold text-content-inverse shadow-modal"
        >
          <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </section>
  );
}
