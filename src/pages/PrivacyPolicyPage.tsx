import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Database,
  Clock,
  Share2,
  UserCheck,
  ArrowLeft,
  ChevronRight,
  KeyRound,
  Trash2,
  CheckCircle2,
  Server,
} from 'lucide-react';
import Button from '../components/ui/Button';

/**
 * Trang Chính sách Bảo mật thông tin (/chinh-sach-bao-mat)
 * Phản ánh chính xác kiến trúc bảo mật, lưu trữ và xử lý dữ liệu thực tế của hệ thống Fashion Website.
 */
export default function PrivacyPolicyPage() {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Chính Sách Bảo Mật | FASHION WEBSITE';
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
              Chính sách bảo mật
            </li>
          </ol>
        </nav>

        {/* Luxury Header Banner */}
        <div className="mb-8 rounded-xs border border-[#C9A961]/35 bg-[#111111] p-7 sm:p-10 text-white shadow-md">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <div className="mb-2.5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#C9A961]">
                <ShieldCheck size={15} />
                <span>Cam Kết Bảo Vệ Dữ Liệu Cá Nhân</span>
              </div>
              <h1 className="m-0 text-2xl font-bold uppercase tracking-wide text-white sm:text-3xl">
                Chính Sách Bảo Mật Thông Tin
              </h1>
              <p className="mt-3 text-xs sm:text-sm leading-relaxed text-gray-300">
                Chính sách này quy định chi tiết cách <strong className="text-white">FASHION WEBSITE</strong> thu thập,
                mã hóa, lưu trữ, luân chuyển và bảo vệ dữ liệu cá nhân của khách hàng trong toàn bộ quá trình xác thực,
                mua sắm, thanh toán, đổi trả hàng và tư vấn trực tuyến trên hệ thống.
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

          {/* Highlights Strip */}
          <div className="mt-7 grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-3 text-xs">
            <div className="flex items-center gap-2.5 text-gray-200">
              <Lock size={15} className="shrink-0 text-[#C9A961]" />
              <span>Mã hóa mật khẩu BCrypt &amp; JWT HS512</span>
            </div>
            <div className="flex items-center gap-2.5 text-gray-200">
              <Clock size={15} className="shrink-0 text-[#C9A961]" />
              <span>Tự động dọn tin nhắn CSKH sau 30 ngày</span>
            </div>
            <div className="flex items-center gap-2.5 text-gray-200">
              <UserCheck size={15} className="shrink-0 text-[#C9A961]" />
              <span>Chủ động chỉnh sửa &amp; tự xóa tài khoản</span>
            </div>
          </div>
        </div>

        {/* Main Policy Sections */}
        <div className="flex flex-col gap-6">
          {/* 1. Dữ liệu thu thập */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-4 flex items-center gap-2.5">
              <Database size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                1. Danh mục dữ liệu cá nhân được thu thập
              </h2>
            </div>
            <p className="mb-4 text-sm leading-relaxed text-[#555555]">
              Hệ thống chỉ thu thập các trường thông tin cần thiết phục vụ trực tiếp cho việc định danh tài khoản, giao
              nhận đơn hàng và hỗ trợ sau bán hàng:
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xs border border-[#E8E4DC] bg-[#FAF8F5] p-4">
                <h3 className="m-0 mb-2 text-sm font-bold text-[#111111]">
                  a) Thông tin hồ sơ &amp; Xác thực tài khoản
                </h3>
                <ul className="list-disc space-y-1.5 pl-4 text-xs sm:text-sm leading-relaxed text-[#555555]">
                  <li>
                    <strong>Tài khoản nội bộ:</strong> Tên đăng nhập cố định (<code>username</code>), mật khẩu đã mã
                    hóa, họ và tên, giới tính, ngày sinh, email, số điện thoại chuẩn 10 số Việt Nam và ảnh đại diện.
                  </li>
                  <li>
                    <strong>Liên kết Google OAuth 2.0 (SSO):</strong> Khi đăng nhập qua Google, hệ thống chỉ xác thực{' '}
                    <code>Google ID Token</code> để đồng bộ email, họ tên và ảnh đại diện; tuyệt đối không thu thập mật
                    khẩu Google của quý khách.
                  </li>
                </ul>
              </div>

              <div className="rounded-xs border border-[#E8E4DC] bg-[#FAF8F5] p-4">
                <h3 className="m-0 mb-2 text-sm font-bold text-[#111111]">
                  b) Thông tin giao dịch, Vận chuyển &amp; Tương tác
                </h3>
                <ul className="list-disc space-y-1.5 pl-4 text-xs sm:text-sm leading-relaxed text-[#555555]">
                  <li>
                    <strong>Sổ địa chỉ &amp; Đơn hàng:</strong> Tỉnh/thành phố, phường/xã, địa chỉ chi tiết, phân loại
                    địa chỉ (<em>Nhà riêng, Văn phòng, Khác</em>), lịch sử đặt mua và sử dụng mã giảm giá.
                  </li>
                  <li>
                    <strong>Đổi trả &amp; Hoàn tiền:</strong> Hình ảnh minh chứng tình trạng sản phẩm và thông tin tài
                    khoản ngân hàng thụ hưởng (tên ngân hàng, số tài khoản, tên chủ tài khoản) để chuyển khoản hoàn
                    tiền.
                  </li>
                  <li>
                    <strong>Hành vi tương tác sản phẩm:</strong> Lượt xem sản phẩm, thời lượng quan tâm và biến thể
                    màu/kích cỡ đã chọn của tài khoản đăng nhập nhằm cá nhân hóa gợi ý trang phục.
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* 2. Mục đích sử dụng */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-4 flex items-center gap-2.5">
              <CheckCircle2 size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                2. Mục đích xử lý và sử dụng thông tin
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#555555]">
              <li>
                <strong className="text-[#111111]">Quản lý phiên đăng nhập &amp; Khôi phục tài khoản:</strong> Xác thực
                người dùng, cấp mã mật khẩu tạm thời qua email khi quên mật khẩu và gửi ưu đãi dịp sinh nhật hoặc mã
                chào mừng thành viên mới vào Ví Voucher.
              </li>
              <li>
                <strong className="text-[#111111]">Xử lý đơn hàng &amp; Giao nhận:</strong> Tự động tính phí vận chuyển,
                thời gian giao dự kiến, khởi tạo vận đơn giao hàng hoặc vận đơn thu hồi hàng đổi trả tận nơi.
              </li>
              <li>
                <strong className="text-[#111111]">Thông báo &amp; Hỗ trợ thời gian thực:</strong> Gửi thông báo tức
                thời khi đơn hàng chuyển trạng thái (<em>Đang xử lý, Đang giao, Đã giao</em>), cập nhật tiến trình kiểm
                định hoàn tiền và đồng bộ tin nhắn chăm sóc khách hàng trực tuyến.
              </li>
              <li>
                <strong className="text-[#111111]">Cá nhân hóa trải nghiệm với AI Stylist:</strong> Xây dựng hồ sơ sở
                thích thời trang (màu sắc, kích cỡ, dòng sản phẩm ưu tiên) để gợi ý trang phục phù hợp và hỗ trợ tư vấn
                phối đồ chính xác hơn.
              </li>
            </ul>
          </section>

          {/* 3. Cơ chế bảo mật kỹ thuật thực tế */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-4 flex items-center gap-2.5">
              <Server size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                3. Biện pháp kỹ thuật bảo mật dữ liệu trên hệ thống
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-xs border border-[#E8E4DC] p-4">
                <KeyRound size={18} className="mt-0.5 shrink-0 text-[#C9A961]" />
                <div className="text-xs sm:text-sm leading-relaxed text-[#555555]">
                  <strong className="block text-[#111111] mb-1">Băm mật khẩu một chiều BCrypt</strong>
                  Mật khẩu người dùng được mã hóa một chiều bằng thuật toán <code>BCrypt</code> (độ mạnh 10 vòng) trước
                  khi ghi vào cơ sở dữ liệu; không bất kỳ cá nhân hay quản trị viên nào có thể đọc được mật khẩu gốc.
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xs border border-[#E8E4DC] p-4">
                <Lock size={18} className="mt-0.5 shrink-0 text-[#C9A961]" />
                <div className="text-xs sm:text-sm leading-relaxed text-[#555555]">
                  <strong className="block text-[#111111] mb-1">JWT HS512, Xoay vòng khóa &amp; Thu hồi tức thời</strong>
                  Phiên làm việc sử dụng chữ ký số <code>HS512</code> với <code>Access Token</code> ngắn hạn (15 phút)
                  và cơ chế xoay vòng <code>Refresh Token</code> (07 ngày). Khi đăng xuất hoặc đổi mật khẩu, định danh
                  token lập tức được đưa vào danh sách thu hồi (<code>Blacklist</code>).
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xs border border-[#E8E4DC] p-4">
                <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#C9A961]" />
                <div className="text-xs sm:text-sm leading-relaxed text-[#555555]">
                  <strong className="block text-[#111111] mb-1">Phân quyền chặt chẽ &amp; Chống truy cập chéo</strong>
                  Hệ thống phân tách quyền hạn theo vai trò (<code>CUSTOMER</code>, <code>STAFF</code>,{' '}
                  <code>ADMIN</code>) và xác minh chủ sở hữu trên từng đơn hàng, sổ địa chỉ, giỏ hàng và phiếu đổi trả,
                  ngăn chặn hành vi xem trộm dữ liệu của tài khoản khác.
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xs border border-[#E8E4DC] p-4">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#C9A961]" />
                <div className="text-xs sm:text-sm leading-relaxed text-[#555555]">
                  <strong className="block text-[#111111] mb-1">Cô lập kênh giao tiếp thời gian thực</strong>
                  Mọi kết nối <code>STOMP WebSocket</code> đều phải xác thực JWT hợp lệ; tin nhắn hỗ trợ và thông báo
                  cá nhân chỉ được định tuyến riêng tới hàng đợi định danh của đúng chủ tài khoản.
                </div>
              </div>
            </div>
          </section>

          {/* 4. Lưu trữ hình ảnh & Tự động dọn dẹp */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-4 flex items-center gap-2.5">
              <Clock size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                4. Thời hạn lưu trữ và cơ chế tự động dọn dẹp dữ liệu
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#555555]">
              <li>
                <strong className="text-[#111111]">Kiểm duyệt tệp tải lên:</strong> Các tệp ảnh đại diện, ảnh đánh giá
                sản phẩm, ảnh bằng chứng đổi trả và ảnh đính kèm trong khung chat đều được kiểm tra định dạng an toàn (
                <code>JPG, PNG, WEBP</code>) và giới hạn dung lượng tối đa <code>5MB/tệp</code> trên hạ tầng lưu trữ đám
                mây <strong>Cloudinary</strong>.
              </li>
              <li>
                <strong className="text-[#111111]">Tự động xóa lịch sử chat CSKH sau 30 ngày:</strong> Hệ thống thiết
                lập tiến trình tự động chạy vào lúc <strong>02:00 sáng hàng ngày</strong> để dọn dẹp các tin nhắn hỗ trợ
                trực tuyến cũ hơn <strong>30 ngày</strong>, đồng thời xóa vĩnh viễn tệp ảnh đính kèm tương ứng trên
                Cloudinary nhằm bảo vệ quyền riêng tư của khách hàng.
              </li>
              <li>
                <strong className="text-[#111111]">Hồ sơ giao dịch &amp; Đổi trả:</strong> Thông tin đơn hàng, hóa đơn
                thanh toán và chứng từ hoàn tiền được lưu trữ bảo toàn để phục vụ đối soát kế toán, bảo hành và giải
                quyết khiếu nại theo quy định pháp luật thương mại điện tử.
              </li>
            </ul>
          </section>

          {/* 5. Chia sẻ bên thứ ba */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-4 flex items-center gap-2.5">
              <Share2 size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                5. Phạm vi chia sẻ dữ liệu với đối tác tích hợp
              </h2>
            </div>
            <p className="mb-3 text-sm leading-relaxed text-[#555555]">
              <strong>FASHION WEBSITE</strong> cam kết tuyệt đối không bán hoặc chia sẻ danh sách khách hàng cho bên thứ
              ba vì mục đích tiếp thị thương mại. Dữ liệu chỉ được kết nối tự động ở mức tối thiểu cần thiết với các đối
              tác hạ tầng sau:
            </p>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#555555]">
              <li>
                <strong className="text-[#111111]">Đơn vị vận chuyển Giao Hàng Nhanh (GHN):</strong> Chỉ nhận tên người
                nhận, số điện thoại liên hệ và địa chỉ giao/lấy hàng nhằm tính cước phí và điều phối bưu tá.
              </li>
              <li>
                <strong className="text-[#111111]">Cổng thanh toán trực tuyến VNPay:</strong> Quá trình thanh toán trực
                tuyến được chuyển hướng an toàn sang cổng VNPay và xác thực bằng chữ ký số <code>HMAC-SHA512</code>; hệ
                thống của chúng tôi <strong>không lưu trữ</strong> số thẻ ngân hàng, mã CVV hay mã OTP của quý khách.
              </li>
              <li>
                <strong className="text-[#111111]">Hạ tầng đám mây Cloudinary &amp; Google Gemini AI:</strong> Phục vụ
                lưu trữ hình ảnh hiển thị và xử lý ngữ cảnh tư vấn kích cỡ, phối đồ thời trang mà không đính kèm mật
                khẩu hay dữ liệu tài chính cá nhân.
              </li>
            </ul>
          </section>

          {/* 6. Quyền của khách hàng */}
          <section className="rounded-xs border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-2xs">
            <div className="mb-4 flex items-center gap-2.5">
              <Trash2 size={20} className="shrink-0 text-[#C9A961]" />
              <h2 className="m-0 text-base sm:text-lg font-bold uppercase tracking-wide text-[#111111]">
                6. Quyền kiểm soát, chỉnh sửa và xóa dữ liệu của khách hàng
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#555555]">
              <li>
                <strong className="text-[#111111]">Chủ động xem và cập nhật hồ sơ:</strong> Quý khách có thể truy cập và
                chỉnh sửa họ tên, giới tính, ngày sinh, email, số điện thoại, tải mới hoặc xóa ảnh đại diện bất cứ lúc
                nào tại trang{' '}
                <Link to="/account/profile" className="font-semibold text-[#111111] underline hover:text-[#C9A961]">
                  Thông Tin &amp; Địa Chỉ
                </Link>
                .
              </li>
              <li>
                <strong className="text-[#111111]">Quản lý sổ địa chỉ an toàn:</strong> Quý khách có toàn quyền thêm
                mới, thay đổi địa chỉ mặc định hoặc xóa địa chỉ khỏi sổ địa chỉ (hệ thống áp dụng cơ chế xóa mềm để ẩn
                khỏi danh bạ cá nhân mà không làm sai lệch địa chỉ trên các đơn hàng cũ đã giao).
              </li>
              <li>
                <strong className="text-[#111111]">Đổi mật khẩu &amp; Quyền tự xóa tài khoản:</strong> Tại mục{' '}
                <Link to="/account/password" className="font-semibold text-[#111111] underline hover:text-[#C9A961]">
                  Mật Khẩu &amp; Bảo Mật
                </Link>
                , quý khách có thể thay đổi mật khẩu (tự động thu hồi mọi phiên đăng nhập cũ) hoặc sử dụng chức năng{' '}
                <strong>Xóa Tài Khoản</strong> để vô hiệu hóa tài khoản cá nhân và giải phóng email/tên đăng nhập trên
                hệ thống.
              </li>
            </ul>
          </section>

          {/* Bottom Navigation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xs border border-[#E8E4DC] bg-white p-5 text-xs sm:text-sm text-[#555555]">
            <span>Xem thêm các quy định liên quan khi mua sắm trên hệ thống:</span>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/dieu-khoan-dich-vu"
                className="font-semibold text-[#111111] underline transition-colors hover:text-[#C9A961]"
              >
                Điều khoản dịch vụ
              </Link>
              <Link
                to="/chinh-sach-doi-tra"
                className="font-semibold text-[#111111] underline transition-colors hover:text-[#C9A961]"
              >
                Chính sách trả hàng &amp; hoàn tiền
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
