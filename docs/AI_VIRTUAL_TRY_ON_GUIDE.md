# TÀI LIỆU KỸ THUẬT & BÁO CÁO LUỒNG XỬ LÝ: PHÒNG THỬ ĐỒ ẢO AI (AI VIRTUAL TRY-ON STUDIO)

> **Dự án:** Website Thương Mại Điện Tử Thời Trang (`Fashion Website`)  
> **Phân hệ:** Trải nghiệm thử trang phục trực tuyến bằng Mô hình Khuếch tán Kép (*Dual Diffusion Virtual Try-On*)  
> **Cấu trúc mã nguồn liên quan:**
> - Giao diện & Điều khiển luồng UI: [TryOnModal.tsx](file:///e:/LapTrinhWWW_BTL/fashion-website-frontend/src/components/tryon/TryOnModal.tsx), [TryOnModal.css](file:///e:/LapTrinhWWW_BTL/fashion-website-frontend/src/components/tryon/TryOnModal.css)
> - Nút tích hợp trang chi tiết sản phẩm: [ProductDetailPage.tsx](file:///e:/LapTrinhWWW_BTL/fashion-website-frontend/src/pages/ProductDetailPage.tsx)
> - Tầng dịch vụ AI & Xoay vòng Token: [aiTryOnService.ts](file:///e:/LapTrinhWWW_BTL/fashion-website-frontend/src/services/aiTryOnService.ts)
> - Tiền xử lý ảnh Canvas & Phân loại trang phục: [aiTryOnDemo.ts](file:///e:/LapTrinhWWW_BTL/fashion-website-frontend/src/utils/aiTryOnDemo.ts)
> - Định nghĩa kiểu dữ liệu (Type Contracts): [aiTryOn.ts](file:///e:/LapTrinhWWW_BTL/fashion-website-frontend/src/types/aiTryOn.ts)

---

## 1. BÀI TOÁN NGHIỆP VỤ & MỤC TIÊU GIẢI PHÁP

### 1.1. Vấn đề thực tế trong mua sắm thời trang trực tuyến
Khi mua quần áo online, rào cản lớn nhất của khách hàng là **không thể hình dung kiểu dáng, màu sắc và độ rủ của trang phục khi khoác lên cơ thể thật của mình**, dẫn tới tâm lý ngần ngại chốt đơn và tỷ lệ đổi trả hàng do không hợp dáng tăng cao.

### 1.2. Giải pháp "Phòng Thử Đồ Ảo AI" trên hệ thống
Hệ thống tích hợp trực tiếp **Phòng Thử Đồ Ảo AI (Virtual Try-On Studio)** ngay tại trang chi tiết sản phẩm với 4 ưu điểm kỹ thuật cốt lõi:
1. **Đa nguồn ảnh đầu vào (3 chế độ linh hoạt):** Tải ảnh cá nhân từ thiết bị (hỗ trợ kéo thả), chụp trực tiếp bằng Camera WebRTC (hỗ trợ cả webcam máy tính và camera trước/sau điện thoại), hoặc chọn ngay **4 Mẫu Studio chuẩn vóc dáng Việt Nam** (2 Nam, 2 Nữ) để thử trong 1 cú nhấp chuột.
2. **Kiến trúc Mô hình Khuếch tán Kép (Dual AI Diffusion Engine):** Tự động định tuyến thông minh giữa **IDM-VTON** (chuyên biệt cho Áo thân trên độ nét cao) và **OOTDiffusion DressCode** (chuyên biệt cho Quần tây, Quần short, Jean và Váy/Đầm liền thân).
3. **Cơ chế Xoay vòng khóa dự phòng tự động (Auto-Token Failover Pool):** Quản lý danh sách nhiều khóa Hugging Face (`VITE_HF_TOKENS`), tự động bắt lỗi hết hạn mức GPU (`429 / ZeroGPU Quota`), chuyển sang khóa dự phòng kế tiếp và thực thi lại hoàn toàn trong suốt với người dùng.
4. **Tối ưu hiệu năng Frontend:** Tải lười (`React.lazy` + `Suspense`) giúp không làm nặng gói tải trang ban đầu; chuẩn hóa ảnh về tỷ lệ `3:4 (768×1024 px)` ngay trên trình duyệt bằng `HTML5 Canvas` trước khi gửi lên máy chủ GPU.

---

## 2. KIẾN TRÚC TỔNG THỂ & SƠ ĐỒ LUỒNG XỬ LÝ

### 2.1. Sơ đồ kiến trúc định tuyến Dual AI Engine (Flowchart)

```mermaid
flowchart TD
    subgraph UI["Tầng Giao Diện React (Client Browser)"]
        A["Trang Chi Tiết Sản Phẩm\n(Nút 'THỬ ĐỒ ẢO AI')"] -->|React.lazy| B["TryOnModal\n(Phòng Thử Đồ Ảo AI)"]
        
        subgraph Sources["3 Nguồn Ảnh Đầu Vào"]
            S1["Tab 1: Tải ảnh từ máy\n(JPG / PNG / WEBP)"]
            S2["Tab 2: Chụp trực tiếp\n(WebRTC Camera Stream)"]
            S3["Tab 3: Mẫu Studio có sẵn\n(2 Mẫu Nam & 2 Mẫu Nữ)"]
        end

        B --> S1 & S2 & S3
        S1 & S2 & S3 --> C["Chuẩn hóa ảnh HTML5 Canvas\nResize & Crop chuẩn 3:4 (768×1024, JPEG 96%)"]
        C --> D["Nhận diện vùng trang phục\ndetectCategory(productName)"]
    end

    subgraph Service["Tầng Điều Phối AI (aiTryOnService.ts)"]
        D -->|upper_body: Áo| E1["Dịch mô tả sang CLIP Prompt\ntranslateGarmentDescription()"]
        E1 --> F1["Engine 1: yisol/IDM-VTON\nEndpoint: /tryon (22 hoặc 32 steps)"]
        
        D -->|lower_body / dresses:\nQuần & Váy/Đầm| F2["Engine 2: levihsu/OOTDiffusion\nEndpoint: /process_dc"]

        F1 & F2 --> G{"Kiểm tra phản hồi\nZeroGPU / Quota?"}
        G -->|Lỗi 429 / Hết Quota| H["rotateToken(): Đổi Token dự phòng\nXóa cache kết nối & Thử lại"]
        H --> F1 & F2
    end

    G -->|Thành công| I["extractOutputUrl()\nTrích xuất ảnh kết quả HD"]
    I --> J["Màn hình Kết Quả\nGiữ nút so sánh Before/After & Tải ảnh về máy"]
```

### 2.2. Sơ đồ tuần tự luồng xử lý chi tiết (Sequence Diagram)

```mermaid
sequenceDiagram
    actor User as Khách hàng
    participant PDP as ProductDetailPage
    participant Modal as TryOnModal
    participant Canvas as HTML5 Canvas (aiTryOnDemo)
    participant Service as AiTryOnService
    participant HF as Hugging Face GPU Space

    User->>PDP: Nhấn nút "THỬ ĐỒ ẢO AI"
    PDP->>Modal: Lazy-load & truyền {productName, productImage}
    Modal->>Canvas: detectCategory(productName) -> Tự chọn Áo / Quần / Váy
    User->>Modal: Chọn ảnh (Upload / Chụp Camera / Mẫu Studio) & Chế độ (Nhanh / HD)
    Modal->>Canvas: resizeAndOptimizeImage(file, 768, 1024)
    Canvas-->>Modal: Trả về Blob JPEG chuẩn 3:4
    User->>Modal: Nhấn "Thử Áo Nhanh" / "Thử Áo Nét HD Studio"
    Modal->>Service: generateTryOn({personImage, garmentImage, category, denoiseSteps, onProgress})
    Service-->>Modal: onProgress(15% - Chặng 1: Tối ưu ảnh đầu vào)
    Service->>Canvas: Chuẩn hóa đồng thời ảnh người & ảnh sản phẩm shop (Promise.all)
    Service-->>Modal: onProgress(30% - Chặng 2: Kết nối máy chủ GPU)
    Service->>HF: Client.connect(Space, { token })
    alt Token hiện tại hết hạn mức GPU (429 / Quota Exceeded)
        HF-->>Service: Trả lỗi Quota / Rate Limit
        Service->>Service: rotateToken() chuyển sang Token dự phòng kế tiếp
        Service->>HF: Tái kết nối với Token mới
    end
    Service-->>Modal: onProgress(50%..94% - Chặng 3: May đo AI + Nội suy thanh tiến trình)
    Service->>HF: predict('/tryon' hoặc '/process_dc', payload)
    HF-->>Service: Trả về dữ liệu ảnh đã dệt ghép trang phục
    Service-->>Modal: onProgress(96%..100% - Chặng 4: Hoàn thiện)
    Service-->>Modal: Trả về TryOnResult {outputImageUrl, originalPersonImageUrl}
    Modal-->>User: Hiển thị ảnh kết quả + Giữ để so sánh ảnh gốc + Tải ảnh HD
```

### 2.3. Lý do thiết kế kiến trúc Kép (Dual AI Engine)
- **Giới hạn nếu chỉ dùng 1 mô hình đơn lẻ:** Mô hình `yisol/IDM-VTON` được huấn luyện trên tập dữ liệu *VITON-HD* chuyên về thân trên (áo sơ mi, áo thun, polo, blazer). Bộ tách vùng cơ thể (*DensePose + Human Parsing*) của nó mặc định khóa vùng cần thay thế ở phần thân trên; nếu đưa ảnh quần tây hoặc quần short vào, mô hình sẽ nhận diện sai vùng may.
- **Giải pháp kết hợp 2 mô hình chuyên biệt:**
  - **Nhánh 1 – `yisol/IDM-VTON` (`upper_body`):** Tái tạo cực kỳ sắc nét cổ áo, hàng cúc, logo thêu nhỏ, chất liệu sợi dệt và đổ bóng tự nhiên theo tư thế cánh tay của người mặc.
  - **Nhánh 2 – `levihsu/OOTDiffusion` (`lower_body` & `dresses`):** Huấn luyện trên tập *DressCode Dataset*, phân tách chính xác ranh giới thắt lưng – hông – ống chân để ghép quần dài, quần short và đầm liền thân mà không làm biến dạng phần áo phía trên.

---

## 3. PHÂN TÍCH LUỒNG CODE CHI TIẾT KÈM COMMENT (DÙNG CHO BÁO CÁO & VẤN ĐÁP)

Dưới đây là 6 bước xử lý cốt lõi trích từ mã nguồn thực tế kèm giải thích chi tiết từng dòng lệnh để đưa vào báo cáo:

### Bước 1: Tự động nhận diện danh mục & Chuyển ngữ CLIP Prompt (`src/utils/aiTryOnDemo.ts`)
Ngay khi khách hàng mở Phòng thử đồ từ một sản phẩm bất kỳ, hệ thống phân tích tên tiếng Việt của sản phẩm để tự động chọn đúng vùng thử (`Áo`, `Quần`, hoặc `Váy/Đầm`), đồng thời dịch sang câu mô tả tiếng Anh chuẩn để bộ mã hóa văn bản **CLIP Text Encoder** của mô hình Diffusion hiểu đúng cấu trúc trang phục.

```typescript
/**
 * Bước 1A: Tự động phân loại vùng thử đồ từ tên sản phẩm tiếng Việt
 */
export function detectCategory(productName: string): TryOnCategory {
  const lower = productName.toLowerCase();

  // Nhóm từ khóa thân dưới -> định tuyến sang OOTDiffusion (Lower-body)
  if (
    lower.includes('quần') ||
    lower.includes('short') ||
    lower.includes('pant') ||
    lower.includes('trouser') ||
    lower.includes('jean')
  ) {
    return 'lower_body';
  }

  // Nhóm từ khóa đầm liền -> định tuyến sang OOTDiffusion (Dress)
  if (
    lower.includes('váy') ||
    lower.includes('đầm') ||
    lower.includes('dress') ||
    lower.includes('jumpsuit')
  ) {
    return 'dresses';
  }

  // Mặc định là trang phục thân trên -> định tuyến sang IDM-VTON
  return 'upper_body';
}

/**
 * Bước 1B: Chuyển đổi tên sản phẩm tiếng Việt sang CLIP Text Prompt tiếng Anh
 * giúp mô hình khuếch tán giữ đúng phom cổ áo, tay áo và chất liệu
 */
export function translateGarmentDescription(
  productName: string,
  category: TryOnCategory
): string {
  const lower = productName.toLowerCase();

  if (category === 'lower_body') {
    if (lower.includes('short')) {
      return 'a pair of casual short pants, bermuda shorts, bottom wear, lower body clothing';
    }
    if (lower.includes('tây') || lower.includes('âu')) {
      return 'a pair of formal trousers, dress pants, bottom wear, lower body clothing';
    }
    if (lower.includes('jean')) {
      return 'a pair of denim jeans, trousers, bottom wear, lower body clothing';
    }
    return 'a pair of pants, trousers, bottom wear, lower body clothing';
  }

  if (category === 'dresses') {
    return 'an elegant one-piece dress, full body women clothing';
  }

  // Nhánh thân trên (Upper-body)
  if (lower.includes('sơ mi') || lower.includes('shirt')) {
    return 'a stylish collared shirt, long sleeve dress shirt, upper body top';
  }
  if (lower.includes('thun') || lower.includes('t-shirt') || lower.includes('polo')) {
    return 'a casual t-shirt, short sleeve polo top, upper body garment';
  }
  if (lower.includes('khoác') || lower.includes('jacket') || lower.includes('blazer')) {
    return 'a modern jacket, blazer coat, outerwear, upper body garment';
  }

  return 'an upper body fashion top, shirt, clothing';
}
```

---

### Bước 2: Thu nhận ảnh qua Camera WebRTC & Xử lý chống lật gương (`src/components/tryon/TryOnModal.tsx`)
Khi người dùng chọn tab **Chụp ảnh trực tiếp**, hệ thống xin quyền truy cập luồng video độ phân giải cao theo tỷ lệ dọc `3:4`. Điểm kỹ thuật quan trọng: khung xem trước (`<video>`) được lật gương bằng CSS (`scaleX(-1)`) để người dùng dễ căn chỉnh như soi gương, nhưng khi vẽ lên `<canvas>` để xuất file ảnh gửi cho AI thì giữ nguyên chiều ảnh gốc để không làm đảo ngược chi tiết.

```typescript
/**
 * Bước 2A: Khởi tạo luồng WebRTC Camera chuẩn tỷ lệ dọc 3:4
 * Tương thích cả trình duyệt máy tính và Safari iOS (chạy inline, không bật trình phát toàn màn hình)
 */
const startCamera = useCallback(async (preferredFacing: 'user' | 'environment' = facingMode) => {
  // Yêu cầu luồng video tỷ lệ 3:4 (1080x1440), tắt thu âm thanh
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: preferredFacing }, // 'user': camera trước | 'environment': camera sau
      aspectRatio: { ideal: 3 / 4 },
      width: { ideal: 1080, max: 1920 },
      height: { ideal: 1440, max: 1920 },
    },
    audio: false,
  });

  const video = videoRef.current!;
  // Giữ luồng video phát trực tiếp bên trong khung Modal trên thiết bị di động
  video.playsInline = true;
  video.muted = true;
  video.srcObject = stream;
  await video.play();
}, [facingMode]);

/**
 * Bước 2B: Chụp khung hình hiện tại từ thẻ <video> xuất thành Blob JPEG chất lượng cao (0.96)
 */
const handleCapturePhoto = () => {
  const video = videoRef.current;
  if (!video || !video.videoWidth) return;

  // Khởi tạo Canvas đúng bằng độ phân giải thực của cảm biến Camera
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d')!;

  // Vẽ khung hình gốc không bị lật ngược chữ/người rồi nén thành Blob JPEG
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  canvas.toBlob((blob) => {
    if (!blob) return;
    setCameraBlob(blob);
    setCameraPreviewUrl(URL.createObjectURL(blob));
    stopCamera(); // Giải phóng phần cứng camera ngay sau khi chụp xong
  }, 'image/jpeg', 0.96);
};
```

---

### Bước 3: Tiền xử lý & Chuẩn hóa ảnh `768×1024` trên trình duyệt (`src/utils/aiTryOnDemo.ts`)
Ảnh chụp bằng điện thoại hiện đại thường nặng `5MB – 15MB` với độ phân giải `4000×3000`, nếu truyền thẳng qua mạng sẽ rất chậm và gây tràn bộ nhớ VRAM trên GPU. Hàm `resizeAndOptimizeImage` đưa mọi ảnh người mẫu và ảnh quần áo về đúng kích thước chuẩn `768×1024 px` của kiến trúc VITON-HD ngay tại máy khách:

```typescript
/**
 * Bước 3: Chuẩn hóa kích thước và nén ảnh về khung chuẩn 3:4 (768 x 1024 px)
 * Giúp tăng tốc độ tải lên máy chủ GPU và tránh lỗi tràn bộ nhớ (Out-of-Memory)
 */
export async function resizeAndOptimizeImage(
  source: Blob | File | string,
  targetWidth = 768,
  targetHeight = 1024
): Promise<Blob> {
  // Nếu nguồn là URL (ảnh sản phẩm shop hoặc ảnh Mẫu Studio), tải về dưới dạng Blob qua CORS
  const imageBlob = typeof source === 'string' ? await urlToBlob(source) : source;

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(imageBlob);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl); // Giải phóng bộ nhớ tạm ngay sau khi giải mã ảnh

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(imageBlob);

      // Đổ nền trung tính và tính tỷ lệ co giãn đồng nhất (cover/center) không làm méo dáng người
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      const scale = Math.max(targetWidth / img.width, targetHeight / img.height);
      const x = (targetWidth - img.width * scale) / 2;
      const y = (targetHeight - img.height * scale) / 2;

      ctx.drawImage(img, x, y, img.width * scale, img.height * scale);

      // Xuất ra định dạng JPEG chất lượng 96% (~150KB - 300KB, nhẹ hơn ảnh gốc 20 lần)
      canvas.toBlob(
        (blob) => resolve(blob || imageBlob),
        'image/jpeg',
        0.96
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Không thể đọc file ảnh để tối ưu kích thước.'));
    };

    img.src = objectUrl;
  });
}
```

---

### Bước 4 & Bước 5: Định tuyến Dual Engine & Tự động đổi Token dự phòng (`src/services/aiTryOnService.ts`)
Đây là "trái tim" của toàn bộ phân hệ thử đồ ảo: song song chuẩn hóa 2 luồng ảnh, tái sử dụng kết nối WebSocket (`Lazy Connection Pooling`), chọn mô hình phù hợp theo danh mục và tự động xoay vòng sang khóa dự phòng (`rotateToken`) nếu khóa hiện hành chạm trần hạn mức GPU.

```typescript
/**
 * Bước 4 & 5: Điều phối Dual AI Engine kết hợp cơ chế Auto-Token Failover
 */
public async generateTryOn(options: TryOnRequestOptions): Promise<TryOnResult> {
  const startTime = Date.now();
  const {
    personImage,
    garmentImage,
    garmentDescription,
    category = 'upper_body',
    denoiseSteps = 30, // 22 bước (Thử Nhanh) hoặc 32 bước (Nét HD Studio)
    seed = 42,
    onProgress,
  } = options;

  const isLowerOrDress = category === 'lower_body' || category === 'dresses';

  // 1. Tối ưu song song cả ảnh người mặc và ảnh sản phẩm của shop về chuẩn 768x1024
  onProgress?.({
    percent: 15,
    stage: 'Chuẩn bị dữ liệu',
    detail: 'Đang tối ưu hóa kích thước ảnh đầu vào...',
  });

  const [personOptimizedBlob, garmentOptimizedBlob] = await Promise.all([
    resizeAndOptimizeImage(personImage, 768, 1024),
    typeof garmentImage === 'string'
      ? resizeAndOptimizeImage(await urlToBlob(garmentImage), 768, 1024)
      : resizeAndOptimizeImage(garmentImage, 768, 1024),
  ]);

  const personBlobUrl = URL.createObjectURL(personOptimizedBlob);

  // 2. Vòng lặp thực thi có khả năng chịu lỗi (Fault-Tolerant Retry với danh sách Token dự phòng)
  for (let attempt = 0; attempt < this.tokens.length; attempt++) {
    try {
      if (isLowerOrDress) {
        // --- NHÁNH A: QUẦN & VÁY/ĐẦM -> GỌI MÔ HÌNH OOTDIFFUSION ---
        onProgress?.({ percent: 30, stage: 'Kết nối máy chủ GPU', detail: 'Đang kết nối OOTDiffusion...' });
        const ootdClient = await this.getOotdClient();

        onProgress?.({ percent: 55, stage: 'May đo AI', detail: 'Đang dệt ghép quần/váy vào vóc dáng...' });
        const result = await ootdClient.predict('/process_dc', {
          vton_img: handle_file(personOptimizedBlob), // Ảnh người mặc
          garm_img: handle_file(garmentOptimizedBlob), // Ảnh quần/váy
          category: category === 'lower_body' ? 'Lower-body' : 'Dress',
          n_samples: 1,
          n_steps: Math.min(30, Math.max(18, denoiseSteps)),
          image_scale: 2.2, // Hệ số bám sát đặc trưng sản phẩm gốc (CFG Scale)
          seed: seed === 42 ? -1 : seed,
        });

        const outputUrl = extractOutputUrl(result.data);
        return {
          outputImageUrl: outputUrl,
          originalPersonImageUrl: personBlobUrl,
          garmentImageUrl: typeof garmentImage === 'string' ? garmentImage : URL.createObjectURL(garmentImage),
          productName: garmentDescription,
          executionTimeSec: Math.round((Date.now() - startTime) / 1000),
        };
      } else {
        // --- NHÁNH B: ÁO THÂN TRÊN -> GỌI MÔ HÌNH IDM-VTON ---
        onProgress?.({ percent: 30, stage: 'Kết nối máy chủ GPU', detail: 'Đang kết nối IDM-VTON...' });
        const idmClient = await this.getIdmClient();

        onProgress?.({ percent: 50, stage: 'May đo AI', detail: 'Đang tái tạo cổ áo, sợi vải và ánh sáng...' });
        const englishDescription = translateGarmentDescription(garmentDescription, 'upper_body');

        const result = await idmClient.predict('/tryon', {
          dict: {
            background: handle_file(personOptimizedBlob), // Ảnh người mặc
            layers: [],
            composite: null,
          },
          garm_img: handle_file(garmentOptimizedBlob),    // Ảnh áo của shop
          garment_des: englishDescription,                // Mô tả tiếng Anh chuẩn CLIP
          is_checked: true,                               // Bật tự động tách vùng cơ thể (Auto-masking DensePose)
          is_checked_crop: false,                         // Giữ nguyên khung hình toàn thân đã chuẩn hóa
          denoise_steps: denoiseSteps,                    // Số bước khử nhiễu Diffusion
          seed,
        });

        const outputUrl = extractOutputUrl(result.data);
        return {
          outputImageUrl: outputUrl,
          originalPersonImageUrl: personBlobUrl,
          garmentImageUrl: typeof garmentImage === 'string' ? garmentImage : URL.createObjectURL(garmentImage),
          productName: garmentDescription,
          executionTimeSec: Math.round((Date.now() - startTime) / 1000),
        };
      }
    } catch (error: any) {
      // 3. Nếu phát hiện lỗi hết hạn mức GPU (429 / ZeroGPU Quota) và vẫn còn Token dự phòng:
      if (this.isQuotaOrTokenError(error) && this.currentTokenIndex + 1 < this.tokens.length) {
        this.rotateToken('Hạn mức GPU của Token hiện tại đã hết'); // Đổi sang Token kế tiếp & xóa kết nối cũ
        await new Promise((res) => setTimeout(res, 1000));         // Nghỉ 1s trước khi tự động chạy lại
        continue;
      }
      throw error;
    }
  }
}
```

---

### Bước 6: Nội suy thanh tiến trình 4 chặng & So sánh Before/After (`src/components/tryon/TryOnModal.tsx`)
Trong khoảng thời gian máy chủ GPU đang chạy vòng lặp khử nhiễu Diffusion (từ mốc `50%` đến `95%`), giao diện sử dụng bộ đếm nội suy tiệm cận (`Smooth Asymptotic Interpolation`) để thanh tiến trình di chuyển mượt mà qua 4 chặng (`Tối ưu ảnh` → `Kết nối GPU` → `May đo AI` → `Hoàn thiện`) thay vì đứng khựng một chỗ, sau đó cung cấp nút **Giữ để so sánh ảnh gốc** trên cả chuột máy tính lẫn cảm ứng điện thoại:

```typescript
/**
 * Bước 6A: Nội suy mượt thanh tiến trình tiệm cận mốc 94% trong lúc đợi GPU hoàn tất khử nhiễu
 */
useEffect(() => {
  if (status !== 'processing') return;

  setDisplayPercent((prev) => Math.max(prev, progress.percent));
  const smoothTimer = setInterval(() => {
    setDisplayPercent((prev) => {
      const base = Math.max(prev, progress.percent);
      if (base >= 94) return base;                 // Giữ ở 94% chờ ảnh thật tải xong để nhảy lên 100%
      if (base < 45) return Math.min(45, base + 2); // Tăng nhanh ở giai đoạn chuẩn bị & kết nối
      if (base < 75) return base + 1;               // Tăng đều ở giai đoạn dệt ghép trang phục
      return Math.min(94, Number((base + 0.4).toFixed(1))); // Chậm dần tự nhiên ở bước tinh chỉnh cuối
    });
  }, 500);

  return () => clearInterval(smoothTimer);
}, [status, progress.percent]);

/**
 * Bước 6B: Cơ chế nhấn giữ (Press-and-Hold) để đối chiếu tức thời Ảnh Gốc vs Ảnh Đã Mặc Đồ AI
 * Hỗ trợ đồng thời sự kiện Chuột (Desktop) và Cảm ứng (Mobile/Tablet)
 */
<div className="tryon-result-container">
  <img
    src={isComparing ? result.originalPersonImageUrl : result.outputImageUrl}
    alt="Kết quả thử đồ ảo AI"
  />
  <button
    type="button"
    className="tryon-btn-compare"
    onMouseDown={() => setIsComparing(true)}
    onMouseUp={() => setIsComparing(false)}
    onMouseLeave={() => setIsComparing(false)}
    onTouchStart={() => setIsComparing(true)}
    onTouchEnd={() => setIsComparing(false)}
    onTouchCancel={() => setIsComparing(false)}
  >
    {isComparing ? 'Đang hiện ảnh gốc...' : 'Giữ để so sánh ảnh gốc'}
  </button>
</div>
```

---

## 4. TỔNG HỢP CÁC TÍNH NĂNG TRÊN GIAO DIỆN ĐỂ TRÌNH BÀY TRONG BÁO CÁO

| Thành phần giao diện | Chức năng & Ý nghĩa trải nghiệm người dùng (UX) |
| :--- | :--- |
| **3 Tab nguồn ảnh đầu vào** | `Tải ảnh từ máy` (kéo thả/chọn tệp), `Chụp ảnh trực tiếp` (WebRTC kèm khung căn dáng và nút đảo camera trước/sau), `Mẫu Studio có sẵn` (4 mẫu Nam/Nữ chuẩn tỷ lệ 3:4 mặc đồ trơn tối giản). |
| **Bộ chọn Vùng thử trang phục** | Tự động nhận diện `Áo`, `Quần` hoặc `Váy/Đầm` dựa trên tên sản phẩm và cho phép khách hàng chuyển đổi thủ công. |
| **Bộ chọn Chế độ thử đồ** | `Thử Nhanh` (`22 denoise steps` – ưu tiên tốc độ phản hồi) và `Nét HD Studio` (`32 denoise steps` – tăng cường độ sắc nét sợi vải, cổ áo và nếp gấp). |
| **Khung đối chiếu ảnh đầu vào** | Hiển thị song song 2 khung `Ảnh của bạn` và `Sản phẩm shop` trước khi kích hoạt mô hình để khách kiểm tra lại bố cục. |
| **Thanh tiến trình AI 4 chặng** | Hiển thị trực quan 4 mốc công đoạn (`Tối ưu ảnh` → `Kết nối GPU` → `May đo AI` → `Hoàn thiện`) kèm dải tiến trình mảnh dưới thanh tiêu đề và mẹo thời trang luân phiên. |
| **Màn hình Kết quả & So sánh** | Tích hợp nút nhấn giữ xem `Before / After`, nút `Tải Ảnh HD Về Máy` và nút `Thử Lại Với Ảnh Khác`. |

---

## 5. CẤU HÌNH BIẾN MÔI TRƯỜNG (`.env`)

```env
# Danh sách các khóa Hugging Face cách nhau bởi dấu phẩy (hỗ trợ tự động đổi khóa khi hết hạn mức GPU)
VITE_HF_TOKENS=hf_tokenChinh,hf_tokenDuPhong1,hf_tokenDuPhong2

# Khóa đơn mặc định (dùng khi không khai báo danh sách VITE_HF_TOKENS)
VITE_HF_TOKEN=hf_tokenChinh

# Định danh không gian mô hình AI trên Hugging Face Spaces
VITE_HF_SPACE=yisol/IDM-VTON
VITE_HF_OOTD_SPACE=levihsu/OOTDiffusion
```

> [!IMPORTANT]
> **Lưu ý bảo mật:** Không đưa khóa `hf_...` thật lên kho mã nguồn công khai (file `.env` đã được loại trừ trong `.gitignore`). Khi triển khai thực tế, khai báo các biến `VITE_HF_TOKENS` trong phần *Environment Variables* của nền tảng lưu trữ.
