import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  UserCheck,
  ShoppingBag,
  CreditCard,
  MessageSquare,
  ArrowLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import Button from '../components/ui/Button';

/**
 * Trang Điều khoản Dịch vụ (/dieu-khoan-dich-vu)
 * Đồng bộ với quy trình vận hành thực tế trên hệ thống Fashion Website.
 */
export default function TermsOfServicePage() {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Điều Khoản Dịch Vụ | FASHION WEBSITE';
  }, []);

  return (
    <div className="bg-[#FAF8F5] py-10 pb-24 text-[#111111]">
      <div className="container max-w-5xl">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6">
          <ol className="flex items-center gap-2 text-xs text-[#8A8A8A]">
            <li>
              <Link to="/" className="transition-colors hover:text-[#C9A961]">
                Trang chủ
              </Link>
            </li>
            <ChevronRight size={12} className="text-[#CCCCCC]" />
            <li className="font-semibold text-[#111111]" aria-current="page">
              Điều khoản dịch vụ
            </li>
          </ol>
        </nav>

        {/* Header */}
        <div className="mb-8 rounded-xs border border-[#C9A961]/35 bg-[#111111] p-7 sm:p-10 text-white shadow-md">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <div className="mb-2.5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#C9A961]">
                <FileText size={15} />
                <span>Quy Chế Hoạt Động &amp; Giao Dịch</span>
              </div>
              <h1 className="m-0 text-2xl font-bold uppercase tracking-wide text-white sm:text-3xl">
                Điều Khoản Dịch Vụ
              </h1>
              <p className="mt-3 text-xs sm:text-sm leading-relaxed text-gray-300">
                Khi đăng ký tài khoản hoặc thực hiện đặt hàng tại <strong className="text-white">FASHION WEBSITE</strong>,
                quý khách đồng ý tuân thủ các quy định về tài khoản, đặt hàng, thanh toán, sử dụng ưu đãi và đánh giá
                sản phẩm dưới đây.
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(-1)}
              className="self-start shrink-0 border-white/20 bg-white/10 text-white hover:bg-[#C9A961] hover:text-black hover:border-[#C9A961]"
            >
              <ArrowLeft size={14} className="mr-1.5" />
              Quay Lại
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {/* 1. Tài khoản */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-3 flex items-center gap-2.5">
              <UserCheck size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                1. Tài khoản thành viên &amp; Bảo mật truy cập
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#555555]">
              <li>
                Khách hàng cần cung cấp chính xác họ tên, địa chỉ email và số điện thoại liên lạc hợp lệ để nhận thông
                báo đơn hàng và hỗ trợ giao nhận.
              </li>
              <li>
                Mỗi tài khoản có một tên đăng nhập (<code>username</code>) cố định duy nhất. Khách hàng có trách nhiệm
                bảo mật thông tin đăng nhập và thông báo ngay cho cửa hàng nếu phát hiện truy cập bất thường.
              </li>
              <li>
                Hệ thống có quyền tạm khóa (<code>INACTIVE</code>) các tài khoản có hành vi giả mạo đơn hàng lặp lại,
                lạm dụng mã khuyến mãi hoặc gian lận khiếu nại đổi trả.
              </li>
            </ul>
          </section>

          {/* 2. Đặt hàng & Tồn kho */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-3 flex items-center gap-2.5">
              <ShoppingBag size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                2. Đặt hàng, Tồn kho thời gian thực &amp; Hủy đơn
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#555555]">
              <li>
                Số lượng tồn kho của từng biến thể (màu sắc, kích cỡ) được đồng bộ theo thời gian thực. Đơn hàng chỉ
                được xác lập thành công khi biến thể còn đủ số lượng tồn kho tại thời điểm xác nhận đặt mua.
              </li>
              <li>
                Các mã giảm giá cần được lưu vào <strong>Ví Voucher</strong> cá nhân, còn hạn sử dụng, còn lượt dùng và
                đạt giá trị đơn hàng tối thiểu theo thể lệ của từng chương trình.
              </li>
              <li>
                Đối với đơn hàng thanh toán khi nhận hàng (<strong>COD</strong>), khách hàng có thể chủ động hủy đơn khi
                đơn hàng còn ở trạng thái <strong>Đang xử lý</strong> (chưa bàn giao cho đơn vị vận chuyển).
              </li>
            </ul>
          </section>

          {/* 3. Thanh toán & Vận chuyển */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-3 flex items-center gap-2.5">
              <CreditCard size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                3. Thanh toán &amp; Giao nhận vận chuyển
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#555555]">
              <li>
                Hệ thống hỗ trợ thanh toán tiền mặt khi nhận hàng (<strong>COD</strong>) và thanh toán trực tuyến qua
                cổng <strong>VNPay</strong>. Đơn hàng thanh toán trực tuyến sẽ tự động cập nhật trạng thái ngay sau khi
                giao dịch được VNPay xác nhận thành công.
              </li>
              <li>
                Phí vận chuyển và thời gian giao hàng dự kiến được tính tự động theo biểu phí thực tế của đối tác{' '}
                <strong>Giao Hàng Nhanh (GHN)</strong> dựa trên địa chỉ nhận hàng quý khách đã chọn.
              </li>
            </ul>
          </section>

          {/* 4. Đổi trả & Đánh giá */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-3 flex items-center gap-2.5">
              <MessageSquare size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                4. Đánh giá sản phẩm &amp; Giải quyết đổi trả
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#555555]">
              <li>
                Để đảm bảo tính trung thực, chỉ khách hàng đã mua, thanh toán và nhận hàng thành công (
                <strong>Đã giao</strong>) mới có thể gửi đánh giá sản phẩm (trong vòng <strong>14 ngày</strong> kể từ
                khi nhận hàng, đính kèm tối đa 05 ảnh thực tế).
              </li>
              <li>
                Các yêu cầu trả hàng và hoàn tiền được tiếp nhận trong vòng <strong>07 ngày</strong> kể từ thời điểm
                giao hàng thành công theo đúng quy trình tại{' '}
                <Link
                  to="/chinh-sach-doi-tra"
                  className="font-semibold text-[#111111] underline hover:text-[#C9A961]"
                >
                  Chính sách trả hàng &amp; hoàn tiền
                </Link>
                .
              </li>
            </ul>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xs border border-[#E8E4DC] bg-white p-5 text-xs sm:text-sm text-[#555555]">
            <span className="inline-flex items-center gap-2">
              <RotateCcw size={15} className="text-[#C9A961]" />
              <span>Tìm hiểu cách hệ thống bảo vệ dữ liệu cá nhân của bạn:</span>
            </span>
            <Link
              to="/chinh-sach-bao-mat"
              className="font-semibold text-[#111111] underline transition-colors hover:text-[#C9A961]"
            >
              Xem Chính sách bảo mật thông tin
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
