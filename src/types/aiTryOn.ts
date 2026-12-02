/**
 * Danh mục vùng trang phục cần thử để định tuyến sang mô hình AI tương ứng:
 * - 'upper_body': Áo sơ mi, áo polo, áo thun, áo khoác -> Định tuyến tới yisol/IDM-VTON
 * - 'lower_body': Quần tây, quần jean, quần short, chân váy -> Định tuyến tới levihsu/OOTDiffusion
 * - 'dresses': Váy liền thân, đầm -> Định tuyến tới levihsu/OOTDiffusion
 */
export type TryOnCategory = 'upper_body' | 'lower_body' | 'dresses';

/**
 * Các trạng thái trong vòng đời một phiên thử đồ ảo AI trên giao diện
 */
export type TryOnStatus = 'idle' | 'preparing' | 'uploading' | 'processing' | 'success' | 'error';

/**
 * Thông tin tiến độ xử lý thời gian thực truyền qua callback onProgress
 */
export interface TryOnProgress {
  /** Phần trăm hoàn thành ước tính (0 - 100) */
  percent: number;
  /** Tên công đoạn hiện tại (VD: 'Chuẩn bị dữ liệu', 'Kết nối máy chủ GPU'...) */
  stage: string;
  /** Mô tả chi tiết tác vụ đang diễn ra ở dưới nền */
  detail: string;
}

/**
 * Kết quả trả về sau khi mô hình Diffusion hoàn tất sinh ảnh
 */
export interface TryOnResult {
  /** Đường dẫn ảnh kết quả người mẫu đã mặc trang phục mới */
  outputImageUrl: string;
  /** Đường dẫn Blob ảnh gốc của khách hàng (đã chuẩn hóa 768x1024) để đối chiếu Before/After */
  originalPersonImageUrl: string;
  /** Đường dẫn ảnh sản phẩm gốc của cửa hàng */
  garmentImageUrl: string;
  /** Tên sản phẩm đã thử */
  productName: string;
  /** Tổng thời gian thực thi (tính bằng giây) phục vụ theo dõi hiệu năng kỹ thuật */
  executionTimeSec: number;
}

/**
 * Tham số đầu vào của hàm điều phối thử đồ AI generateTryOn()
 */
export interface TryOnRequestOptions {
  /** Ảnh chân dung/toàn thân của khách hàng hoặc Mẫu Studio (Blob, File hoặc URL) */
  personImage: Blob | File | string;
  /** Ảnh sản phẩm trang phục cần thử từ cửa hàng */
  garmentImage: Blob | File | string;
  /** Tên/mô tả sản phẩm (sẽ được dịch tự động sang CLIP Prompt tiếng Anh) */
  garmentDescription: string;
  /** Vùng trang phục: thân trên, thân dưới hoặc đầm liền */
  category?: TryOnCategory;
  /** Số bước khử nhiễu Diffusion (22 steps cho Thử Nhanh, 32 steps cho Nét HD Studio) */
  denoiseSteps?: number;
  /** Hạt giống ngẫu nhiên cố định giúp tái lập kết quả ổn định */
  seed?: number;
  /** Hàm callback cập nhật thanh tiến trình 4 chặng trên UI */
  onProgress?: (progress: TryOnProgress) => void;
}
