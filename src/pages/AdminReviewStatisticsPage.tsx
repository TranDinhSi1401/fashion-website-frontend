import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUp,
  RefreshCw,
  Star,
  MessageSquare,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  CheckCircle2,
  Bot,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  Flag,
  Eye,
  EyeOff,
  Trash2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import AdminNav from '../components/admin/AdminNav';
import { Button, Input, Select, Modal, Pagination } from '../components/ui';
import { useNotifications } from '../context/NotificationContext';
import { reviewService } from '../services/reviewService';
import { ProductReviewResponse, ReviewHandleAction } from '../types/review';
import { extractErrorMessage } from '../utils/format';
import styles from './AdminReviewStatisticsPage.module.css';

const REPORT_REASON_LABELS: Record<string, string> = {
  SPAM: 'Spam / Quảng cáo',
  OFFENSIVE: 'Ngôn từ phản cảm, xúc phạm',
  IRRELEVANT: 'Nội dung không liên quan sản phẩm',
  FALSE_INFO: 'Thông tin sai sự thật / Gây hiểu lầm',
  OTHER: 'Khác',
};

function getReportReasonLabel(reason?: string | null): string {
  if (!reason) return 'Không rõ';
  return REPORT_REASON_LABELS[reason] || reason;
}

function isPendingReport(review?: ProductReviewResponse | null): boolean {
  if (!review) return false;
  return (review.reportCount ?? 0) > 0 && !review.hidden;
}

const PAGE_SIZE = 10;
const MAX_CUSTOM_AI_DAYS = 90; // Tối đa 3 tháng (90 ngày)

interface ReviewStatsSnapshot {
  total: number;
  average: number;
  countByStar: Record<number, number>;
  verifiedCount: number;
  withImagesCount: number;
  withCommentCount: number;
  ratingOnlyCount: number;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
  positiveCommentCount: number;
  neutralCommentCount: number;
  negativeCommentCount: number;
}

const todayDate = () => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)!.value).join('-');
};

const startOfMonthDate = () => {
  const today = todayDate();
  return today.slice(0, 7) + '-01';
};

const daysBefore = (value: string, days: number) => {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};

const validDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

const formatDateVN = (dateStr?: string) => {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

function renderFormattedInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-content-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAiReport({ content }: { content: string }) {
  const lines = content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return (
    <div className={styles.aiReportContent}>
      {lines.map((line, index) => {
        const cleanedHeading = line.replace(/^#{1,4}\s*/, '');
        const isNumberedSection =
          /^(📊|1\.|2\.|3\.|4\.|🌟|⚠️|💡)/.test(cleanedHeading) &&
          (cleanedHeading.length < 110 || cleanedHeading === cleanedHeading.toUpperCase());

        if (isNumberedSection) {
          return (
            <div key={index} className={styles.aiSectionHeading}>
              {renderFormattedInline(cleanedHeading.replace(/\*\*/g, ''))}
            </div>
          );
        }

        if (/^[-•*]\s+/.test(line)) {
          const bulletBody = line.replace(/^[-•*]\s+/, '');
          return (
            <div key={index} className={styles.aiBulletRow}>
              <span className={styles.aiBulletDot} />
              <div className="flex-1">{renderFormattedInline(bulletBody)}</div>
            </div>
          );
        }

        return (
          <p key={index} className="m-0">
            {renderFormattedInline(line)}
          </p>
        );
      })}
    </div>
  );
}

const computeReviewStats = (reviews: ProductReviewResponse[]): ReviewStatsSnapshot => {
  const total = reviews.length;
  const countByStar: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  if (total === 0) {
    return {
      total: 0,
      average: 0,
      countByStar,
      verifiedCount: 0,
      withImagesCount: 0,
      withCommentCount: 0,
      ratingOnlyCount: 0,
      positiveCount: 0,
      neutralCount: 0,
      negativeCount: 0,
      positiveCommentCount: 0,
      neutralCommentCount: 0,
      negativeCommentCount: 0,
    };
  }

  let sumRating = 0;
  let verifiedCount = 0;
  let withImagesCount = 0;
  let withCommentCount = 0;
  let positiveCount = 0;
  let neutralCount = 0;
  let negativeCount = 0;
  let positiveCommentCount = 0;
  let neutralCommentCount = 0;
  let negativeCommentCount = 0;

  reviews.forEach((r) => {
    const star = Math.max(1, Math.min(5, Math.round(r.rating || 5)));
    countByStar[star] = (countByStar[star] || 0) + 1;
    sumRating += star;

    const hasComment = Boolean(r.comment && r.comment.trim().length > 0);
    if (hasComment) withCommentCount++;
    if (r.verifiedPurchase) verifiedCount++;
    if (r.images && r.images.length > 0) withImagesCount++;

    if (star >= 4) {
      positiveCount++;
      if (hasComment) positiveCommentCount++;
    } else if (star === 3) {
      neutralCount++;
      if (hasComment) neutralCommentCount++;
    } else {
      negativeCount++;
      if (hasComment) negativeCommentCount++;
    }
  });

  return {
    total,
    average: Number((sumRating / total).toFixed(1)),
    countByStar,
    verifiedCount,
    withImagesCount,
    withCommentCount,
    ratingOnlyCount: total - withCommentCount,
    positiveCount,
    neutralCount,
    negativeCount,
    positiveCommentCount,
    neutralCommentCount,
    negativeCommentCount,
  };
};

export default function AdminReviewStatisticsPage() {
  const today = todayDate();
  const startOfMonth = startOfMonthDate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { refresh: refreshNotifications } = useNotifications();

  const [appliedRange, setAppliedRange] = useState({ from: startOfMonth, to: today });
  const [draftRange, setDraftRange] = useState({ from: startOfMonth, to: today });
  const [starFilter, setStarFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [allReviews, setAllReviews] = useState<ProductReviewResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rangeError, setRangeError] = useState('');

  // Trạng thái AI Tóm tắt (Mặc định khi vào trang là 1 ngày = Hôm nay)
  const [aiPresetDays, setAiPresetDays] = useState<string>('1');
  const [customAiDays, setCustomAiDays] = useState<string>('7');
  const [appliedAiDays, setAppliedAiDays] = useState<number>(1);
  const [aiSummary, setAiSummary] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [isAiCollapsed, setIsAiCollapsed] = useState(false);
  const hasInitialAutoSummarizedRef = useRef(false);

  // Modal chi tiết đánh giá & xử lý báo cáo
  const [selectedReview, setSelectedReview] = useState<ProductReviewResponse | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [deletedReviewMessage, setDeletedReviewMessage] = useState<string | null>(null);
  const [deletedReviewId, setDeletedReviewId] = useState<number | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Hộp xác nhận Xóa / Ẩn / Bỏ ẩn kèm ô nhập ghi chú
  const [confirmAction, setConfirmAction] = useState<'HIDE' | 'DELETE' | 'UNHIDE' | null>(null);
  const [handleNoteInput, setHandleNoteInput] = useState<string>('');
  const [handleSubmitting, setHandleSubmitting] = useState<boolean>(false);
  const [handleError, setHandleError] = useState<string>('');
  const [handleFeedback, setHandleFeedback] = useState<string | null>(null);
  const [isReviewDeletedInSession, setIsReviewDeletedInSession] = useState<boolean>(false);
  const [isReviewHandledLock, setIsReviewHandledLock] = useState<boolean>(false);

  // Phân trang & Nút nổi lên đầu trang
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false);
  const reviewListSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 320);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Khoảng ngày của riêng phần Tóm tắt AI: tính từ ngày hiện tại lùi về N ngày (bao gồm cả hôm nay, tối đa 90 ngày)
  const aiRange = useMemo(() => {
    const safeDays = Math.max(1, Math.min(MAX_CUSTOM_AI_DAYS, Math.floor(appliedAiDays || 1)));
    const from = daysBefore(today, safeDays - 1);
    return { from, to: today, days: safeDays };
  }, [appliedAiDays, today]);

  useEffect(() => {
    if (appliedAiDays > MAX_CUSTOM_AI_DAYS) {
      setAppliedAiDays(1);
      setAiPresetDays('1');
    }
  }, [appliedAiDays]);

  // Danh sách đánh giá thuộc phạm vi tóm tắt AI
  const aiTargetReviews = useMemo(() => {
    const fromTime = new Date(aiRange.from + 'T00:00:00').getTime();
    const toTime = new Date(aiRange.to + 'T23:59:59.999').getTime();

    return allReviews.filter((r) => {
      if (!r.createdAt) return false;
      const t = new Date(r.createdAt).getTime();
      return t >= fromTime && t <= toTime;
    });
  }, [allReviews, aiRange]);

  const aiTargetStats = useMemo(() => computeReviewStats(aiTargetReviews), [aiTargetReviews]);

  // Đánh giá thuộc khoảng ngày đang áp dụng
  const filteredReviews = useMemo(() => {
    const fromTime = new Date(appliedRange.from + 'T00:00:00').getTime();
    const toTime = new Date(appliedRange.to + 'T23:59:59.999').getTime();

    return allReviews.filter((r) => {
      if (!r.createdAt) return true;
      const t = new Date(r.createdAt).getTime();
      return t >= fromTime && t <= toTime;
    });
  }, [allReviews, appliedRange]);

  const stats = useMemo(() => computeReviewStats(filteredReviews), [filteredReviews]);

  const pendingReportCountInRange = useMemo(
    () => filteredReviews.filter((r) => isPendingReport(r)).length,
    [filteredReviews]
  );

  const hiddenCountInRange = useMemo(
    () => filteredReviews.filter((r) => Boolean(r.hidden)).length,
    [filteredReviews]
  );

  // Danh sách hiển thị ở bảng (áp dụng thêm lọc mức sao + lọc trạng thái báo cáo/ẩn + tìm kiếm từ khóa)
  const displayReviews = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();

    return filteredReviews.filter((r) => {
      if (starFilter !== 'all' && Math.round(r.rating) !== Number(starFilter)) {
        return false;
      }
      if (statusFilter === 'reported' && !isPendingReport(r)) {
        return false;
      }
      if (statusFilter === 'hidden' && !r.hidden) {
        return false;
      }
      if (keyword) {
        const productName = (r.productName || `Sản phẩm #${r.productId}`).toLowerCase();
        const reviewer = (r.fullName || r.userName || `Khách hàng #${r.userId}`).toLowerCase();
        const comment = (r.comment || '').toLowerCase();
        if (
          !productName.includes(keyword) &&
          !reviewer.includes(keyword) &&
          !comment.includes(keyword)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [filteredReviews, starFilter, statusFilter, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [appliedRange.from, appliedRange.to, starFilter, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(displayReviews.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedReviews = useMemo(() => {
    const startIdx = (safeCurrentPage - 1) * PAGE_SIZE;
    return displayReviews.slice(startIdx, startIdx + PAGE_SIZE);
  }, [displayReviews, safeCurrentPage]);

  const startItemIndex = displayReviews.length === 0 ? 0 : (safeCurrentPage - 1) * PAGE_SIZE + 1;
  const endItemIndex = Math.min(displayReviews.length, safeCurrentPage * PAGE_SIZE);

  // Gọi AI tạo tóm tắt theo số ngày tính đến hôm nay (bao gồm cả hôm nay, tự động giới hạn 1..90 ngày)
  const handleGenerateAiSummaryByDays = useCallback(
    async (daysCount: number) => {
      const safeDays = Math.max(
        1,
        Math.min(MAX_CUSTOM_AI_DAYS, Number.isFinite(daysCount) && daysCount >= 1 ? Math.floor(daysCount) : 1)
      );
      const from = daysBefore(today, safeDays - 1);
      const to = today;

      setAppliedAiDays(safeDays);
      setAiError('');
      setIsAiCollapsed(false);

      const fromTime = new Date(from + 'T00:00:00').getTime();
      const toTime = new Date(to + 'T23:59:59.999').getTime();

      const targetReviews = allReviews.filter((r) => {
        if (!r.createdAt) return false;
        const t = new Date(r.createdAt).getTime();
        return t >= fromTime && t <= toTime;
      });

      const targetStats = computeReviewStats(targetReviews);
      const scopeLabel =
        safeDays === 1
          ? `hôm nay (${formatDateVN(today)})`
          : `${safeDays} ngày gần nhất tính cả hôm nay (${formatDateVN(from)} – ${formatDateVN(to)})`;

      if (targetReviews.length === 0) {
        setAiSummary('');
        return;
      }

      if (targetStats.withCommentCount === 0) {
        const starBreakdown = [5, 4, 3, 2, 1]
          .filter((s) => (targetStats.countByStar[s] || 0) > 0)
          .map((s) => `${s}★: ${targetStats.countByStar[s]} lượt`)
          .join(' · ');

        const ratingOnlyReport = [
          `1. 🌟 TỔNG QUAN ĐÁNH GIÁ (${scopeLabel.toUpperCase()})`,
          `- Ghi nhận ${targetStats.total} lượt đánh giá (Điểm trung bình: ${targetStats.average}/5.0 sao · ${starBreakdown}).`,
          `- Toàn bộ ${targetStats.total} lượt đánh giá chỉ chấm điểm sao và không để lại bình luận văn bản.`,
          '2. 💡 ĐỀ XUẤT CHO CỬA HÀNG',
          '- Khuyến khích khách hàng để lại nhận xét chữ và hình ảnh thực tế sau khi nhận hàng.',
        ].join('\n');

        setAiSummary(ratingOnlyReport);
        return;
      }

      setAiLoading(true);
      try {
        const truncateComment = (text?: string | null) => {
          const clean = (text || '').trim().replace(/\s+/g, ' ');
          return clean.length > 180 ? clean.slice(0, 180) + '…' : clean;
        };

        const negativeReviews = targetReviews
          .filter((r) => r.rating <= 2 && r.comment?.trim())
          .map((r) => `- [${r.rating}★${r.productName ? ` | ${r.productName}` : ''}] ${truncateComment(r.comment)}`)
          .slice(0, 15);

        const neutralReviews = targetReviews
          .filter((r) => Math.round(r.rating) === 3 && r.comment?.trim())
          .map((r) => `- [3★${r.productName ? ` | ${r.productName}` : ''}] ${truncateComment(r.comment)}`)
          .slice(0, 10);

        const positiveReviews = targetReviews
          .filter((r) => r.rating >= 4 && r.comment?.trim())
          .map((r) => `- [${r.rating}★${r.productName ? ` | ${r.productName}` : ''}] ${truncateComment(r.comment)}`)
          .slice(0, 15);

        const prompt = `Bạn là Trợ lý Quản lý Chất lượng của Fashion Website.
Thống kê đánh giá sản phẩm trong ${scopeLabel}:
- Tổng số: ${targetStats.total} lượt (Trung bình: ${targetStats.average}/5 sao, ${targetStats.withCommentCount} lượt có bình luận chữ)
- Tích cực (4-5 sao): ${targetStats.positiveCount} lượt
- Trung lập (3 sao): ${targetStats.neutralCount} lượt
- Chưa hài lòng (1-2 sao): ${targetStats.negativeCount} lượt

BÌNH LUẬN TIÊU CỰC (1-2 sao):
${negativeReviews.length > 0 ? negativeReviews.join('\n') : 'Không có bình luận tiêu cực.'}

BÌNH LUẬN TRUNG LẬP (3 sao):
${neutralReviews.length > 0 ? neutralReviews.join('\n') : 'Không có bình luận 3 sao.'}

BÌNH LUẬN TÍCH CỰC (4-5 sao):
${positiveReviews.length > 0 ? positiveReviews.join('\n') : 'Không có bình luận 4-5 sao.'}

Hãy tóm tắt ngắn gọn, súc tích theo 3 mục:
1. 🌟 ĐIỂM KHÁCH HÀNG HÀI LÒNG NHẤT
2. ⚠️ VẤN ĐỀ KHÁCH HÀNG PHÀN NÀN & GÓP Ý
3. 💡 ĐỀ XUẤT CẢI THIỆN CHO SHOP`;

        const res = await reviewService.generateAdminAiSummary(prompt);
        const trimmed = (res || '').trim();
        if (!trimmed) {
          setAiError('Dịch vụ AI trả về phản hồi rỗng. Vui lòng nhấn Tóm tắt để thử lại.');
        } else {
          setAiSummary(trimmed);
        }
      } catch (err) {
        setAiError(
          extractErrorMessage(
            err,
            'Không thể tạo báo cáo tóm tắt bằng AI. Vui lòng thử lại sau.'
          )
        );
      } finally {
        setAiLoading(false);
      }
    },
    [allReviews, today]
  );

  const loadAllReviews = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const res = await reviewService.getAllReviews(signal);
      if (!signal?.aborted) {
        setAllReviews(res.data || []);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(extractErrorMessage(err, 'Không tải được danh sách đánh giá.'));
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadAllReviews(controller.signal);
    return () => controller.abort();
  }, [loadAllReviews]);

  const openReviewDetailModal = useCallback(
    async (reviewId: number, fallbackReview?: ProductReviewResponse) => {
      setDetailModalOpen(true);
      setPreviewImage(null);
      setConfirmAction(null);
      setHandleNoteInput('');
      setHandleError('');
      setHandleFeedback(null);
      setDeletedReviewMessage(null);
      setDeletedReviewId(reviewId);
      setIsReviewDeletedInSession(false);
      setIsReviewHandledLock(false);

      if (fallbackReview) {
        setSelectedReview(fallbackReview);
      } else {
        setSelectedReview(null);
      }

      setDetailLoading(true);
      try {
        const res = await reviewService.getAdminReviewById(reviewId);
        if (res.data) {
          setSelectedReview(res.data);
          setAllReviews((prev) => {
            const exists = prev.some((item) => item.id === res.data.id);
            if (!exists) return [res.data, ...prev];
            return prev.map((item) => (item.id === res.data.id ? res.data : item));
          });
        }
      } catch (err) {
        const msg = extractErrorMessage(err, 'Đánh giá này đã bị xóa');
        setSelectedReview(null);
        setDeletedReviewMessage(msg);
      } finally {
        setDetailLoading(false);
      }
    },
    []
  );

  // Tự động gọi API chi tiết và mở khung chi tiết khi URL có tham số ?reviewId=...
  const reviewIdQueryParam = searchParams.get('reviewId');
  useEffect(() => {
    if (!reviewIdQueryParam) return;
    const parsedId = Number(reviewIdQueryParam);
    if (!Number.isFinite(parsedId) || parsedId <= 0) return;
    void openReviewDetailModal(parsedId);
  }, [reviewIdQueryParam, openReviewDetailModal]);

  const closeReviewDetailModal = () => {
    if (handleSubmitting) return;
    setDetailModalOpen(false);
    setSelectedReview(null);
    setDeletedReviewMessage(null);
    setDeletedReviewId(null);
    setPreviewImage(null);
    setConfirmAction(null);
    setHandleNoteInput('');
    setHandleError('');
    setHandleFeedback(null);
    setIsReviewDeletedInSession(false);
    setIsReviewHandledLock(false);
    if (searchParams.has('reviewId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('reviewId');
      setSearchParams(next, { replace: true });
    }
  };

  const executeHandleReview = async (action: ReviewHandleAction, note?: string) => {
    if (!selectedReview || handleSubmitting) return;
    const trimmedNote = (note || '').trim();
    if ((action === 'HIDE' || action === 'DELETE') && !trimmedNote) {
      setHandleError('Vui lòng nhập ghi chú xử lý bắt buộc.');
      return;
    }

    setHandleSubmitting(true);
    setHandleError('');
    setHandleFeedback(null);
    try {
      const res = await reviewService.handleAdminReview(selectedReview.id, {
        action,
        note: action === 'DISMISS' ? undefined : trimmedNote,
      });

      if (action === 'DELETE') {
        setIsReviewDeletedInSession(true);
        setConfirmAction(null);
        setHandleNoteInput('');
        setHandleFeedback('Đã xóa mềm đánh giá thành công và cập nhật lại điểm sản phẩm.');
        setAllReviews((prev) => prev.filter((item) => item.id !== selectedReview.id));
      } else if (action === 'HIDE') {
        const updated = res.data || {
          ...selectedReview,
          hidden: true,
          handleNote: trimmedNote,
        };
        setSelectedReview(updated);
        setConfirmAction(null);
        setHandleNoteInput('');
        setHandleFeedback('Đã ẩn đánh giá thành công và cập nhật lại điểm sản phẩm.');
        setAllReviews((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      } else if (action === 'UNHIDE') {
        const restoreNote = trimmedNote || 'Khôi phục: nội dung hợp lệ';
        const updated = res.data || {
          ...selectedReview,
          hidden: false,
          reportCount: 0,
          reportReason: null,
          reportNote: null,
          reportedAt: null,
          handleNote: restoreNote,
        };
        setSelectedReview(updated);
        setConfirmAction(null);
        setHandleNoteInput('');
        setHandleFeedback('Đã bỏ ẩn (khôi phục) đánh giá và tính lại điểm sản phẩm.');
        setAllReviews((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      } else {
        const updated = res.data || {
          ...selectedReview,
          reportCount: 0,
          reportReason: null,
          reportNote: null,
          reportedAt: null,
        };
        setSelectedReview(updated);
        setConfirmAction(null);
        setHandleFeedback('Đã bỏ qua báo cáo cho đánh giá này.');
        setAllReviews((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      }

      void refreshNotifications();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể xử lý đánh giá. Vui lòng thử lại.');
      setHandleError(msg);
      if (msg.toLowerCase().includes('đã được xử lý') || msg.toLowerCase().includes('đã bị xóa')) {
        setIsReviewHandledLock(true);
      }
    } finally {
      setHandleSubmitting(false);
    }
  };

  // Khi vừa vào trang: mặc định tự động tóm tắt phần của Hôm nay (1 ngày)
  useEffect(() => {
    if (loading || error || hasInitialAutoSummarizedRef.current) return;
    hasInitialAutoSummarizedRef.current = true;
    void handleGenerateAiSummaryByDays(1);
  }, [loading, error, handleGenerateAiSummaryByDays]);

  // Lấy số ngày người dùng đang chọn trên thanh điều khiển AI
  const resolvedSelectedAiDays = useMemo(() => {
    if (aiPresetDays === 'custom') {
      const parsed = Number(customAiDays);
      return Number.isFinite(parsed) ? Math.floor(parsed) : 0;
    }
    return Math.max(1, Number(aiPresetDays) || 1);
  }, [aiPresetDays, customAiDays]);

  const applyFilterForm = (e: FormEvent) => {
    e.preventDefault();
    if (!validDate(draftRange.from) || !validDate(draftRange.to)) {
      setRangeError('Vui lòng chọn ngày hợp lệ.');
      return;
    }
    if (draftRange.from > draftRange.to) {
      setRangeError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }
    if (draftRange.to > today) {
      setRangeError('Không thể chọn ngày kết thúc trong tương lai.');
      return;
    }
    setRangeError('');
    setAppliedRange(draftRange);
  };

  const handleResetFilters = () => {
    const defaultRange = { from: startOfMonth, to: today };
    setRangeError('');
    setDraftRange(defaultRange);
    setAppliedRange(defaultRange);
    setStarFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const positivePct = stats.total > 0 ? Math.round((stats.positiveCount / stats.total) * 100) : 0;
  const negativePct = stats.total > 0 ? Math.round((stats.negativeCount / stats.total) * 100) : 0;

  return (
    <div className={`container py-8 sm:py-10 ${styles.page}`}>
      <AdminNav
        title="Thống kê đánh giá sản phẩm"
        subtitle="Tóm tắt phản hồi bằng AI, tổng quan chỉ số chất lượng và tra cứu danh sách đánh giá"
      />

      {error && <div className={styles.error}>{error}</div>}

      {/* ================= 1. TÓM TẮT ĐÁNH GIÁ BẰNG AI (Ở TRÊN CÙNG - GỌN 1 HÀNG) ================= */}
      <section className={styles.aiSection}>
        <div className={`${styles.aiHeader} ${isAiCollapsed ? styles.aiHeaderCollapsed : ''}`}>
          <div className={styles.aiTitleWrap}>
            <div className={styles.aiIcon}>
              <Bot size={18} />
            </div>
            <div>
              <div className={styles.aiTitleRow}>
                <h2>Tóm tắt AI</h2>
                <span className={styles.aiPeriodText}>
                  {aiRange.days === 1 ? (
                    <>
                      Hôm nay ({formatDateVN(today)}) · <strong>{aiTargetStats.total}</strong> đánh giá
                    </>
                  ) : (
                    <>
                      {aiRange.days} ngày gần nhất ({formatDateVN(aiRange.from)} – {formatDateVN(aiRange.to)}) ·{' '}
                      <strong>{aiTargetStats.total}</strong> đánh giá
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className={styles.aiActions}>
            <div className={styles.aiDaysControl}>
              <select
                id="ai-days-select"
                value={aiPresetDays}
                onChange={(e) => {
                  setAiPresetDays(e.target.value);
                  setAiError('');
                }}
                disabled={aiLoading || loading}
                className={styles.aiDaysSelect}
                aria-label="Chọn phạm vi ngày tóm tắt"
              >
                <option value="1">Hôm nay</option>
                <option value="3">3 ngày gần nhất</option>
                <option value="7">7 ngày gần nhất</option>
                <option value="14">14 ngày gần nhất</option>
                <option value="30">30 ngày gần nhất</option>
                <option value="custom">Tự nhập (tối đa 90 ngày)</option>
              </select>

              {aiPresetDays === 'custom' && (
                <div className={styles.aiDaysInputWrap}>
                  <input
                    type="number"
                    min={1}
                    max={MAX_CUSTOM_AI_DAYS}
                    placeholder="1-90"
                    value={customAiDays}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setCustomAiDays('');
                        setAiError('');
                        return;
                      }
                      const num = Number(raw);
                      if (Number.isFinite(num)) {
                        const clamped = Math.max(1, Math.min(MAX_CUSTOM_AI_DAYS, Math.floor(num)));
                        setCustomAiDays(String(clamped));
                        setAiError('');
                      }
                    }}
                    disabled={aiLoading || loading}
                    className={styles.aiDaysInput}
                    title="Nhập từ 1 đến 90 ngày (tối đa 3 tháng)"
                    aria-label="Nhập số ngày tính từ hôm nay (tối đa 90 ngày)"
                  />
                  <span className={styles.aiDaysUnit}>ngày</span>
                </div>
              )}
            </div>

            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={Sparkles}
              disabled={aiLoading || loading}
              onClick={() => void handleGenerateAiSummaryByDays(resolvedSelectedAiDays)}
            >
              {aiLoading ? 'Đang tóm tắt...' : 'Tóm tắt'}
            </Button>

            <button
              type="button"
              onClick={() => setIsAiCollapsed((prev) => !prev)}
              className={styles.aiCollapseBtn}
              aria-expanded={!isAiCollapsed}
              aria-label={isAiCollapsed ? 'Mở rộng khu vực tóm tắt' : 'Thu gọn khu vực tóm tắt'}
              title={isAiCollapsed ? 'Mở rộng' : 'Thu gọn'}
            >
              {isAiCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
            </button>
          </div>
        </div>

        {!isAiCollapsed && (
          <div className={styles.aiBody}>
            {aiError && <div className={styles.error}>{aiError}</div>}

            {aiLoading ? (
              <div className={styles.aiLoading}>
                <RefreshCw size={16} className="animate-spin text-amber-600" />
                <span>
                  Đang phân tích đánh giá{' '}
                  {resolvedSelectedAiDays === 1
                    ? `hôm nay (${formatDateVN(today)})`
                    : `${resolvedSelectedAiDays} ngày gần nhất`}
                  ...
                </span>
              </div>
            ) : aiTargetStats.total === 0 ? (
              <div className={styles.aiNotice}>
                <span>
                  {aiRange.days === 1 ? (
                    <>
                      Chưa có đánh giá nào trong <strong>hôm nay ({formatDateVN(today)})</strong>. Bạn
                      có thể chọn mốc ngày khác ở góc phải rồi nhấn <strong>Tóm tắt</strong>.
                    </>
                  ) : (
                    <>
                      Không có đánh giá nào trong <strong>{aiRange.days} ngày gần nhất</strong> (
                      {formatDateVN(aiRange.from)} – {formatDateVN(aiRange.to)}).
                    </>
                  )}
                </span>
              </div>
            ) : aiSummary ? (
              <FormattedAiReport content={aiSummary} />
            ) : (
              <div className={styles.aiNotice}>
                <span>
                  Có <strong>{aiTargetStats.total}</strong> đánh giá. Nhấn <strong>Tóm tắt</strong> để
                  xem phân tích AI.
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ================= 2. TỔNG QUAN CHỈ SỐ & PHÂN BỐ MỨC SAO (KHÔNG LẶP LẠI) ================= */}
      <div className={styles.overviewGrid}>
        {/* 4 Thẻ chỉ số cốt lõi */}
        <div className={styles.kpiGrid}>
          <div className={`${styles.kpiCard} ${styles.kpiFeatured}`}>
            <div className={styles.kpiHeader}>
              <span>Điểm trung bình</span>
              <Star size={16} className="fill-amber-400 text-amber-400" />
            </div>
            <div className={styles.kpiValue}>{stats.average} / 5.0</div>
            <p className={styles.kpiSub}>{stats.verifiedCount} đánh giá đã xác thực mua hàng</p>
          </div>

          <div className={styles.kpiCard}>
            <div className={styles.kpiHeader}>
              <span>Tổng lượt đánh giá</span>
              <MessageSquare size={16} className="text-amber-600" />
            </div>
            <div className={styles.kpiValue}>{stats.total.toLocaleString('vi-VN')}</div>
            <p className={styles.kpiSub}>
              {stats.withCommentCount} có bình luận · {stats.withImagesCount} có hình ảnh
            </p>
          </div>

          <div className={styles.kpiCard}>
            <div className={styles.kpiHeader}>
              <span>Hài lòng (4 – 5 sao)</span>
              <ThumbsUp size={16} className="text-emerald-600" />
            </div>
            <div className={`${styles.kpiValue} text-emerald-700`}>{positivePct}%</div>
            <p className={styles.kpiSub}>{stats.positiveCount} lượt đánh giá tích cực</p>
          </div>

          <div className={styles.kpiCard}>
            <div className={styles.kpiHeader}>
              <span>Cần cải thiện (1 – 2 sao)</span>
              <ThumbsDown size={16} className="text-rose-600" />
            </div>
            <div className={`${styles.kpiValue} text-rose-700`}>{negativePct}%</div>
            <p className={styles.kpiSub}>{stats.negativeCount} lượt phản ánh chưa hài lòng</p>
          </div>
        </div>

        {/* Phân bố 5 mức sao */}
        <div className={styles.starPanel}>
          <h3 className={styles.starPanelTitle}>Tỷ lệ phân bố mức sao</h3>
          <div className={styles.starList}>
            {[5, 4, 3, 2, 1].map((star) => {
              const count = stats.countByStar[star] || 0;
              const percent = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
              return (
                <div key={star} className={styles.starRow}>
                  <span className={styles.starLabel}>
                    {star} <Star size={12} className="fill-amber-400 text-amber-400" />
                  </span>
                  <div className={styles.starTrack}>
                    <div className={styles.starFill} style={{ width: `${percent}%` }} />
                  </div>
                  <span className={styles.starCount}>
                    {count} ({percent}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================= 3. DANH SÁCH ĐÁNH GIÁ KÈM BỘ LỌC 1 DÒNG & PHÂN TRANG ================= */}
      <section ref={reviewListSectionRef} className={styles.listPanel}>
        <div className={styles.listHeader}>
          <div>
            <h2>Danh sách đánh giá ({displayReviews.length})</h2>
            <p>Bấm vào một dòng bất kỳ để xem chi tiết nội dung, báo cáo vi phạm và xử lý (Ẩn / Bỏ ẩn / Xóa / Bỏ qua)</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pendingReportCountInRange > 0 && (
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === 'reported' ? 'all' : 'reported'))
                }
                className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-bold transition-colors ${
                  statusFilter === 'reported'
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                }`}
              >
                <Flag size={13} />
                <span>Bị báo cáo ({pendingReportCountInRange})</span>
              </button>
            )}
            {hiddenCountInRange > 0 && (
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === 'hidden' ? 'all' : 'hidden'))
                }
                className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-bold transition-colors ${
                  statusFilter === 'hidden'
                    ? 'border-gray-700 bg-gray-800 text-white'
                    : 'border-gray-300 bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <EyeOff size={13} />
                <span>Đã ẩn ({hiddenCountInRange})</span>
              </button>
            )}
          </div>
        </div>

        {/* Bộ lọc 1 dòng gọn gàng đặt ngay tại Danh sách đánh giá */}
        <form onSubmit={applyFilterForm} className={styles.filterBar} noValidate>
          <Input
            label="Từ ngày"
            type="date"
            value={draftRange.from}
            max={draftRange.to || today}
            onChange={(e) => {
              setDraftRange((prev) => ({ ...prev, from: e.target.value }));
              setRangeError('');
            }}
          />

          <Input
            label="Đến ngày"
            type="date"
            value={draftRange.to}
            min={draftRange.from}
            max={today}
            onChange={(e) => {
              setDraftRange((prev) => ({ ...prev, to: e.target.value }));
              setRangeError('');
            }}
          />

          <Select
            label="Mức sao"
            value={starFilter}
            onChange={(e) => setStarFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Tất cả mức sao' },
              { value: '5', label: '5 sao' },
              { value: '4', label: '4 sao' },
              { value: '3', label: '3 sao' },
              { value: '2', label: '2 sao' },
              { value: '1', label: '1 sao' },
            ]}
          />

          <Select
            label="Trạng thái"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Tất cả trạng thái' },
              {
                value: 'reported',
                label: `Bị báo cáo (${pendingReportCountInRange})`,
              },
              {
                value: 'hidden',
                label: `Đã ẩn (${hiddenCountInRange})`,
              },
            ]}
          />

          <Input
            label="Tìm kiếm"
            type="text"
            placeholder="Tìm theo tên sản phẩm, khách hàng, bình luận..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <div className={styles.filterActions}>
            <Button type="submit" variant="primary" disabled={loading}>
              Lọc
            </Button>
            <Button
              type="button"
              variant="secondary"
              icon={RotateCcw}
              onClick={handleResetFilters}
              disabled={loading}
              title="Đặt lại bộ lọc"
            />
          </div>

          {rangeError && <p className={styles.filterError}>{rangeError}</p>}
        </form>

        {!loading && displayReviews.length > 0 && (
          <div className={styles.tableMetaBar}>
            <span>
              Hiển thị <strong>{startItemIndex}–{endItemIndex}</strong> trên{' '}
              <strong>{displayReviews.length}</strong> đánh giá
            </span>
          </div>
        )}

        {loading ? (
          <div className={styles.message}>Đang tải danh sách đánh giá...</div>
        ) : displayReviews.length === 0 ? (
          <div className={styles.message}>Không có đánh giá nào phù hợp với bộ lọc hiện tại.</div>
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th style={{ width: '110px' }}>Ngày gửi</th>
                    <th style={{ width: '170px' }}>Khách hàng</th>
                    <th style={{ width: '210px' }}>Sản phẩm</th>
                    <th style={{ width: '90px' }}>Số sao</th>
                    <th>Nội dung bình luận</th>
                    <th style={{ width: '130px' }}>Trạng thái</th>
                    <th style={{ width: '105px' }}>Hình ảnh</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedReviews.map((r) => {
                    const reviewerName = r.fullName || r.userName || `Khách hàng #${r.userId}`;
                    const images = r.images || [];
                    const reportCount = r.reportCount ?? 0;
                    const pending = isPendingReport(r);

                    return (
                      <tr
                        key={r.id}
                        onClick={() => void openReviewDetailModal(r.id, r)}
                        className={styles.tableRow}
                        title="Bấm để xem chi tiết và xử lý"
                      >
                        <td className="whitespace-nowrap text-content-muted">
                          {formatDateVN(r.createdAt)}
                        </td>

                        <td>
                          <div className="font-semibold text-content-primary">{reviewerName}</div>
                          {r.verifiedPurchase && (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                              <CheckCircle2 size={11} /> Đã mua hàng
                            </span>
                          )}
                        </td>

                        <td>
                          <div className="font-medium text-content-primary line-clamp-2">
                            {r.productName || `Sản phẩm #${r.productId}`}
                          </div>
                          {r.variantInfo && (
                            <div className="mt-0.5 text-xs text-content-muted">
                              {r.variantInfo}
                            </div>
                          )}
                        </td>

                        <td>
                          <div className="inline-flex items-center gap-1 font-semibold text-content-primary">
                            <span>{r.rating}</span>
                            <Star size={13} className="fill-amber-400 text-amber-400" />
                          </div>
                        </td>

                        <td>
                          {r.comment && r.comment.trim() ? (
                            <p className="m-0 line-clamp-2 text-content-primary">{r.comment}</p>
                          ) : (
                            <span className="text-xs text-content-muted">— Không có nhận xét —</span>
                          )}
                        </td>

                        <td>
                          <div className="flex flex-col items-start gap-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {r.hidden && (
                                <span className="inline-flex items-center gap-1 rounded-sm border border-gray-300 bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-700">
                                  <EyeOff size={11} />
                                  <span>Đã ẩn</span>
                                </span>
                              )}
                              {pending && (
                                <span className="inline-flex items-center gap-1 rounded-sm border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                                  <Flag size={11} />
                                  <span>{reportCount} báo cáo</span>
                                </span>
                              )}
                              {!r.hidden && !pending && (
                                <span className="text-xs text-content-muted">Hiển thị</span>
                              )}
                            </div>
                            {r.hidden && (r.handledByName || r.handledBy || r.handleNote) && (
                              <div className="text-[11px] leading-snug text-content-muted line-clamp-2">
                                {(r.handledByName || r.handledBy) && (
                                  <span className="font-semibold text-content-secondary">
                                    {r.handledByName || `Admin #${r.handledBy}`}
                                    {r.handleNote ? ': ' : ''}
                                  </span>
                                )}
                                {r.handleNote && <span>{r.handleNote}</span>}
                              </div>
                            )}
                          </div>
                        </td>

                        <td>
                          {images.length > 0 ? (
                            <div className={styles.thumbRow}>
                              <img
                                src={images[0].imageUrl}
                                alt="Ảnh đánh giá"
                                className={styles.thumb}
                              />
                              {images.length > 1 && (
                                <span className={styles.thumbMore}>+{images.length - 1}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-content-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <Pagination
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                onPageChange={(page) => {
                  setCurrentPage(page);
                  if (reviewListSectionRef.current) {
                    const top =
                      reviewListSectionRef.current.getBoundingClientRect().top + window.scrollY - 20;
                    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
                  }
                }}
                className="mt-6"
              />
            )}
          </>
        )}
      </section>

      {/* Nút nổi chuyển lại đầu trang */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className={styles.backToTopBtn}
          aria-label="Chuyển lại đầu trang"
          title="Lên đầu trang"
        >
          <ArrowUp size={18} />
        </button>
      )}

      {/* MODAL CHI TIẾT ĐÁNH GIÁ & XỬ LÝ VI PHẠM */}
      <Modal
        isOpen={detailModalOpen}
        onClose={closeReviewDetailModal}
        title={`Chi tiết đánh giá #${selectedReview?.id || deletedReviewId || ''}`}
        maxWidth="660px"
      >
        {detailLoading && !selectedReview ? (
          <div className="py-10 text-center text-sm text-content-secondary">
            Đang tải chi tiết đánh giá...
          </div>
        ) : deletedReviewMessage ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-sm border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="m-0 font-bold">{deletedReviewMessage}</p>
                <p className="m-0 mt-1 text-xs text-rose-600">
                  Đánh giá này không còn tồn tại hoặc đã bị quản trị viên xóa khỏi hệ thống.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-light pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="danger" size="sm" disabled>
                  Xóa
                </Button>
                <Button type="button" variant="secondary" size="sm" disabled>
                  Ẩn
                </Button>
                <Button type="button" variant="outline" size="sm" disabled>
                  Bỏ qua báo cáo
                </Button>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={closeReviewDetailModal}>
                Đóng
              </Button>
            </div>
          </div>
        ) : selectedReview ? (
          <div className="space-y-4">
            {/* Banner Trạng thái hiện tại (Đã xóa / Đã ẩn / Thông tin xử lý gần nhất) */}
            {isReviewDeletedInSession ? (
              <div className="flex items-center gap-2 rounded-sm border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                <Trash2 size={15} className="shrink-0" />
                <span>Đánh giá này đã bị xóa</span>
              </div>
            ) : selectedReview.hidden ? (
              <div className="rounded-sm border border-gray-300 bg-gray-100 px-3.5 py-3 text-xs text-gray-800 space-y-1">
                <div className="flex items-center gap-2 font-bold text-gray-900">
                  <EyeOff size={15} className="shrink-0" />
                  <span>Đánh giá này đang bị ẩn khỏi trang công khai</span>
                </div>
                {(selectedReview.handledByName || selectedReview.handledBy) && (
                  <p className="m-0 text-xs text-gray-700">
                    <span className="font-semibold">Người xử lý: </span>
                    <span>
                      {selectedReview.handledByName || `Quản trị viên #${selectedReview.handledBy}`}
                    </span>
                  </p>
                )}
                {selectedReview.handleNote && (
                  <p className="m-0 text-xs text-gray-700">
                    <span className="font-semibold">Lý do / Ghi chú ẩn: </span>
                    <span>{selectedReview.handleNote}</span>
                  </p>
                )}
              </div>
            ) : selectedReview.handledBy || selectedReview.handleNote ? (
              <div className="rounded-sm border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 space-y-1">
                <div className="flex items-center gap-2 font-bold">
                  <Eye size={14} className="shrink-0 text-emerald-700" />
                  <span>Thông tin xử lý gần nhất</span>
                </div>
                {(selectedReview.handledByName || selectedReview.handledBy) && (
                  <p className="m-0 text-xs text-emerald-800">
                    <span className="font-semibold">Người xử lý: </span>
                    <span>
                      {selectedReview.handledByName || `Quản trị viên #${selectedReview.handledBy}`}
                    </span>
                  </p>
                )}
                {selectedReview.handleNote && (
                  <p className="m-0 text-xs text-emerald-800">
                    <span className="font-semibold">Ghi chú: </span>
                    <span>{selectedReview.handleNote}</span>
                  </p>
                )}
              </div>
            ) : null}

            {/* Khung thông tin Báo cáo vi phạm */}
            <div
              className={`rounded-sm border p-3.5 ${
                (selectedReview.reportCount ?? 0) > 0
                  ? 'border-rose-200 bg-rose-50/70'
                  : 'border-line-light bg-surface'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-content-primary">
                  <Flag
                    size={14}
                    className={
                      (selectedReview.reportCount ?? 0) > 0
                        ? 'text-rose-600'
                        : 'text-content-muted'
                    }
                  />
                  <span>Thông tin báo cáo</span>
                </div>
                <span
                  className={`rounded-sm px-2 py-0.5 text-xs font-bold ${
                    (selectedReview.reportCount ?? 0) > 0
                      ? 'bg-rose-600 text-white'
                      : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  {selectedReview.reportCount ?? 0} lượt báo cáo
                </span>
              </div>

              {(selectedReview.reportCount ?? 0) > 0 ? (
                <div className="mt-2.5 space-y-1 text-xs text-content-primary">
                  <div>
                    <span className="font-semibold text-content-secondary">Lý do mới nhất: </span>
                    <span className="font-bold text-rose-700">
                      {getReportReasonLabel(selectedReview.reportReason)}
                    </span>
                  </div>
                  {selectedReview.reportNote && (
                    <div>
                      <span className="font-semibold text-content-secondary">Mô tả chi tiết: </span>
                      <span>{selectedReview.reportNote}</span>
                    </div>
                  )}
                  {selectedReview.reportedAt && (
                    <div className="text-[11px] text-content-muted">
                      Thời điểm báo cáo gần nhất: {formatDateVN(selectedReview.reportedAt)}
                    </div>
                  )}
                </div>
              ) : (
                <p className="m-0 mt-1.5 text-xs text-content-muted">
                  Đánh giá này hiện không có báo cáo vi phạm nào đang chờ xử lý.
                </p>
              )}
            </div>

            <div className={styles.detailGrid}>
              <div className={styles.detailItem}>
                <div className={styles.detailLabel}>Khách hàng</div>
                <div className={styles.detailValue}>
                  {selectedReview.fullName ||
                    selectedReview.userName ||
                    `Khách hàng #${selectedReview.userId}`}
                </div>
              </div>

              <div className={styles.detailItem}>
                <div className={styles.detailLabel}>Thời gian gửi</div>
                <div className={styles.detailValue}>{formatDateVN(selectedReview.createdAt)}</div>
              </div>

              <div className={styles.detailItem}>
                <div className={styles.detailLabel}>Sản phẩm</div>
                <div className={styles.detailValue}>
                  {selectedReview.productName || `Sản phẩm #${selectedReview.productId}`}
                </div>
                {selectedReview.variantInfo && (
                  <div className="mt-1 text-xs text-content-secondary">
                    Phân loại: {selectedReview.variantInfo}
                  </div>
                )}
              </div>

              <div className={styles.detailItem}>
                <div className={styles.detailLabel}>Mức đánh giá</div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-content-primary">
                    {selectedReview.rating} / 5
                  </span>
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                </div>
              </div>
            </div>

            <div className={styles.commentSection}>
              <div className={styles.detailLabel}>Nội dung nhận xét</div>
              <p className={styles.commentText}>
                {selectedReview.comment?.trim()
                  ? selectedReview.comment
                  : '— Khách hàng không để lại nhận xét bằng lời —'}
              </p>
            </div>

            {selectedReview.images && selectedReview.images.length > 0 && (
              <div>
                <div className={styles.detailLabel}>
                  Hình ảnh đính kèm ({selectedReview.images.length})
                </div>
                <div className={styles.imageGrid}>
                  {selectedReview.images.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      className={styles.thumbWrap}
                      onClick={() => setPreviewImage(img.imageUrl)}
                    >
                      <img src={img.imageUrl} alt="Hình ảnh đánh giá" className={styles.thumbImg} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {previewImage && (
              <div className="mt-3 flex flex-col items-center border border-line-light bg-black/5 p-2">
                <div className="mb-1 flex w-full items-center justify-between px-1">
                  <span className="text-xs text-content-muted">Ảnh phóng to</span>
                  <button
                    type="button"
                    onClick={() => setPreviewImage(null)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Đóng ảnh
                  </button>
                </div>
                <img
                  src={previewImage}
                  alt="Ảnh phóng to"
                  className="max-h-[340px] w-auto max-w-full object-contain"
                />
              </div>
            )}

            {/* Hộp xác nhận có ô nhập ghi chú khi bấm "Xóa", "Ẩn" hoặc "Bỏ ẩn" */}
            {confirmAction && !isReviewDeletedInSession && (
              <div className="rounded-sm border border-line bg-surface p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-content-primary">
                    {confirmAction === 'DELETE'
                      ? 'Xác nhận xóa hẳn đánh giá'
                      : confirmAction === 'UNHIDE'
                        ? 'Xác nhận bỏ ẩn (khôi phục) đánh giá'
                        : 'Xác nhận ẩn đánh giá'}
                  </span>
                  <span className="text-xs text-content-muted">
                    {handleNoteInput.length}/500
                  </span>
                </div>

                <textarea
                  rows={3}
                  maxLength={500}
                  value={handleNoteInput}
                  onChange={(e) => {
                    setHandleNoteInput(e.target.value.slice(0, 500));
                    setHandleError('');
                  }}
                  disabled={handleSubmitting}
                  placeholder={
                    confirmAction === 'UNHIDE'
                      ? 'Nhập ghi chú khôi phục (ví dụ: Khôi phục: nội dung hợp lệ)...'
                      : 'Nhập ghi chú xử lý bắt buộc (lý do ẩn hoặc xóa đánh giá này)...'
                  }
                  className="w-full rounded-sm border border-line bg-surface-body p-2.5 text-sm text-content-primary outline-none focus:border-primary"
                />

                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={handleSubmitting}
                    onClick={() => {
                      setConfirmAction(null);
                      setHandleNoteInput('');
                      setHandleError('');
                    }}
                  >
                    Hủy
                  </Button>
                  <Button
                    type="button"
                    variant={confirmAction === 'DELETE' ? 'danger' : 'primary'}
                    size="sm"
                    loading={handleSubmitting}
                    disabled={
                      handleSubmitting ||
                      (confirmAction !== 'UNHIDE' && handleNoteInput.trim().length === 0)
                    }
                    onClick={() => void executeHandleReview(confirmAction, handleNoteInput)}
                  >
                    {confirmAction === 'DELETE'
                      ? 'Xác nhận xóa'
                      : confirmAction === 'UNHIDE'
                        ? 'Xác nhận bỏ ẩn'
                        : 'Xác nhận ẩn'}
                  </Button>
                </div>
              </div>
            )}

            {handleError && (
              <p className="m-0 text-xs font-medium text-status-error" role="alert">
                {handleError}
              </p>
            )}

            {handleFeedback && (
              <div
                className="flex items-center gap-2 rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"
                role="status"
              >
                <ShieldCheck size={15} className="shrink-0" />
                <span>{handleFeedback}</span>
              </div>
            )}

            {/* Các nút hành động:
                - Nếu đánh giá đang ẩn (selectedReview.hidden): hiện 2 nút "Bỏ ẩn" và "Xóa"
                - Nếu đánh giá đang hiển thị: hiện 3 nút "Xóa", "Ẩn", "Bỏ qua báo cáo" */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-light pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {selectedReview.hidden ? (
                  <>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      icon={Eye}
                      disabled={
                        handleSubmitting || isReviewDeletedInSession || isReviewHandledLock
                      }
                      onClick={() => {
                        setConfirmAction('UNHIDE');
                        setHandleNoteInput('Khôi phục: nội dung hợp lệ');
                        setHandleError('');
                      }}
                    >
                      Bỏ ẩn
                    </Button>

                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      icon={Trash2}
                      disabled={
                        handleSubmitting || isReviewDeletedInSession || isReviewHandledLock
                      }
                      onClick={() => {
                        setConfirmAction('DELETE');
                        setHandleNoteInput('');
                        setHandleError('');
                      }}
                    >
                      Xóa
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      icon={Trash2}
                      disabled={
                        handleSubmitting || isReviewDeletedInSession || isReviewHandledLock
                      }
                      onClick={() => {
                        setConfirmAction('DELETE');
                        setHandleNoteInput('');
                        setHandleError('');
                      }}
                    >
                      Xóa
                    </Button>

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={EyeOff}
                      disabled={
                        handleSubmitting || isReviewDeletedInSession || isReviewHandledLock
                      }
                      onClick={() => {
                        setConfirmAction('HIDE');
                        setHandleNoteInput('');
                        setHandleError('');
                      }}
                    >
                      Ẩn
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        handleSubmitting ||
                        isReviewDeletedInSession ||
                        isReviewHandledLock ||
                        (selectedReview.reportCount ?? 0) <= 0
                      }
                      onClick={() => void executeHandleReview('DISMISS')}
                    >
                      Bỏ qua báo cáo
                    </Button>
                  </>
                )}
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={handleSubmitting}
                onClick={closeReviewDetailModal}
              >
                Đóng
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
