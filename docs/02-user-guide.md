# 02. Hướng Dẫn Sử Dụng / User Guide — VectraDoc AI Studio

> **Hướng dẫn tương tác từng bước | Step-by-Step Interactive Walkthrough**  
> Bao quát toàn bộ sân khấu 3D HNSW, đạo diễn Thế Giới Sống 4 pha (`Knowledge Architect`), thanh trượt Hybrid RRF, lá chắn PII Guard & Red-Team, và Trạm Phân Tích Sâu.

---

## 1. Bố Cục Không Gian Làm Việc / Workspace Layout Overview

Giao diện VectraDoc AI được thiết kế theo 3 vùng trực quan không che khuất (zero overlap) trên cả màn hình máy tính (`1440x900`) và thiết bị di động (`390x844`):

1. **Thanh Tiêu Đề Gọn 48px (`HeaderBar`)**:
   - Bên trái: Biểu trưng **VectraDoc AI** và nhãn `DETERMINISTIC TWIN`.
   - Chính giữa (màn hình rộng `xl+`): Dải đo trực tiếp gồm **Số tài liệu đang bật (`4/4`)**, **Số chunk đã đánh chỉ mục**, **Độ trễ đánh chỉ mục (`ms`)**, và trạng thái **PII Guard**.
   - Bên phải: Nút **Tài Liệu / Docs** (mở khung đọc 4 tài liệu kỹ thuật này), chuyển ngôn ngữ **`EN / VI`**, đổi giao diện **`Light Mode / Espresso`**, bảng phím tắt **`?`**, và xuất bản in kiểm toán **`Print Audit` (A4)**.
2. **Dải Sân Khấu Chính (Hero Band)**:
   - **Thanh Tài Liệu Thu Gọn 44px bên trái**: Mở nhanh ngăn Kho Tài Liệu (`RFC`, `PDPD`, `SOC2`, `10-K`) hoặc bấm nút **`+`** để tải lên file `.pdf/.txt/.md/.json/.csv` hay dán văn bản tùy chỉnh.
   - **Đài Quan Sát HNSW 3D trung tâm (`>= 74%` chiều rộng)**: Không gian WebGL2 hiển thị các tầng tinh thể vector, Kiến Trúc Sư Tri Thức AI, Đầu Dò Ngữ Nghĩa và chùm tia truy xuất RRF.
   - **Thanh Kiểm Định Hybrid RRF bên phải (`316px`)**: Ô nhập truy vấn, 3 câu hỏi mẫu theo miền, thanh trượt Alpha `BM25 <-> Vector`, công tắc Rerank / HNSW / Tiêm Độc / Khiên Bảo Vệ / Mặt Cắt Lõi, chỉ số IR thời gian thực và danh sách Top-K trích dẫn.
3. **Trạm Phân Tích RAG Chuyên Sâu (`Coupled RAG Workbench`)**: Nằm ngay bên dưới sân khấu chính (hoặc bấm nút **`Coupled RAG Workbench`** ở đáy cột phải để cuộn mượt tới 6 tab chuyên sâu).

---

## 2. Điều Khiển Sân Khấu 3D & Góc Máy / 3D Observatory Controls & Camera Presets

### 2.1 Bốn Góc Máy Cài Sẵn (Top-Left Camera Bar)
| Nút điều khiển (`EN` / `VI`) | Vị trí & Mục tiêu | Khi nào nên dùng |
| --- | --- | --- |
| **`Archive` / `Sảnh 3D`** | Toàn cảnh rotunda thư viện lưu trữ & sảnh nghiên cứu | Quan sát trọn vẹn Kiến Trúc Sư Tri Thức AI, Bàn Điều Khiển Vector, Đầu Dò và 4 tầng HNSW cùng lúc. |
| **`Query Dive` / `Chùm RRF`** | Cận cảnh góc chéo phía trên cụm tinh thể | Theo dõi chi tiết đường bay của chùm tia truy xuất RRF và độ cao nâng tầng của Cross-Encoder. |
| **`Manifold` / `Toàn cảnh`** | Nhìn từ trên cao xuống mặt phẳng tọa độ | Đánh giá sự phân tách hình học giữa 4 cụm ngữ nghĩa (`Architecture`, `Financial`, `Security`, `Governance`). |
| **`Cutaway` / `Mặt cắt`** | Bật mặt cắt lõi (`Section Cutaway`) & thu phóng gần bệ | Kiểm tra kết cấu lõi bên trong của bệ quang học và các lớp cắt địa tầng trung thực. |

### 2.2 Thao Tác Chuột, Chế Độ Ánh Sáng & Phím Tắt
- **Xoay quỹ đạo (Orbit)**: Giữ chuột trái và kéo trên vùng 3D.
- **Thu phóng an toàn (Non-Hijacking Zoom)**: Bấm nút **`+`** / **`-`** ở góc dưới bên phải sân khấu, hoặc giữ **`Ctrl + Cuộn chuột`** (`Meta/Alt + Wheel`). Cuộn chuột thông thường sẽ cuộn trang web mượt mà xuống Trạm Phân Tích Sâu mà không bị kẹt trong khung 3D.
- **Chế độ Ánh Sáng (`Light Mode` vs `Espresso`)**: Chuyển tức thì giữa phong cách **Thư Viện Sáng Ivory-Indigo** (Daylight PMREM) và **Đêm Espresso-Obsidian** (Obsidian PMREM, mặc định).
- **Chọn trực tiếp Tinh Thể 3D (WebGL Raycast)**:
  - **Di chuột (Hover)** qua bất kỳ tinh thể chunk nào để mở thẻ thông số nổi (`docCode`, `RANK #k` hoặc tầng `L0..L2`, điểm `BM25`, `Cos`, `RRF`).
  - **Nhấp chuột (Click)** vào tinh thể để camera lướt mượt về đối tượng đó và mở **Thẻ Kiểm Định Chunk (`Chunk Inspector`)** bên cột phải kèm phạm vi ký tự `[startOffset-endOffset]`.
- **Phím tắt nhanh**:
  - `Space`: Tạm dừng / tiếp tục xoay quỹ đạo và hoạt cảnh 3D.
  - `R`: Đưa camera về góc `Archive` mặc định.
  - `L`: Chuyển nhanh ngôn ngữ `EN / VI`.
  - `?`: Bật / tắt bảng chú giải phím tắt.
  - `Escape`: Đóng bảng phím tắt, ngăn tài liệu hoặc cửa sổ pop-up đang mở.

---

## 3. Đạo Diễn Thế Giới Sống 4 Pha / Living World Choreography (`Knowledge Architect`)

Ở cạnh dưới sân khấu 3D là thanh **`RAG Observatory Living Query Director`**. Hệ thống tự động luân chuyển liên tục qua 4 pha kỹ thuật (tổng chu kỳ `20.6 giây`), hoặc bạn có thể bấm trực tiếp vào từng bước `1..4` để khóa pha quan sát và bấm **`Auto` / `Tự động`** để bật lại chế độ tự chạy:

| Pha | Nhãn `EN` / `VI` | Thời lượng & Màu sắc | Diễn biến trực quan của các tác nhân 3D |
| :---: | --- | --- | --- |
| **1** | **`Query Embed`** / `Mã Hóa Câu Hỏi` | `4.8s` · Cyan `#38BDF8` (`1536-d Vec`) | **Kiến Trúc Sư Tri Thức AI** gõ lệnh trên bàn điều khiển vector; **Cầu Vector Truy Vấn** (nhị thập diện có 2 vòng đồng thau) phóng dọc dải cung Bezier từ bộ phát trên bàn lên cổng nhập **HNSW L2**. |
| **2** | **`HNSW Hop`** / `Tìm Kiếm HNSW 3 Tầng` | `5.4s` · Aqua `#22D3EE` (`L2 -> L1 -> L0`) | Kiến Trúc Sư vung tay trái điều phối; **Đầu Dò Ngữ Nghĩa Tự Hành** lướt theo đường cong Catmull-Rom xuyên qua 3 tầng `L2 -> L1 -> L0` và bắn 4 chùm tia tương đồng Cosine (xanh lơ & hổ phách) quét các tinh thể ứng viên. |
| **3** | **`Rerank Cross`** / `Xếp Hạng Lại Reranker` | `5.0s` · Amber `#F59E0B` (`Top-3 Precision`) | 3 **Vòng Hào Quang Cross-Encoder** màu hổ phách có 4 vạch chia caliper quay ngược chiều khóa chặt 3 tinh thể dẫn chứng chính xác nhất, đồng thời làm mờ các chunk nhiễu ngoài Top-K (`nonTopKDimFactor` đạt `0.80`). |
| **4** | **`Cited Answer`** / `Trả Lời Có Trích Dẫn` | `5.4s` · Emerald `#10B981` (`0% Hallucination`) | 3 ống dẫn lục bảo kết nối Top-3 tinh thể ngược về bàn điều khiển, truyền 6 gói tin bát diện xác thực; **Ấn Tín Không Ảo Giác** hình lục giác vàng-lục bảo nở rộ phía trên bàn điều khiển xác nhận câu trả lời đã được kiểm chứng. |

---

## 4. Quy Trình Thực Hành Hybrid RRF, Tiêm Độc 3D & PII Guard

### Bước 1: Chạy Truy Vấn Miền Doanh Nghiệp
Trong cột phải **`Hybrid RRF Studio`**, nhập câu hỏi bất kỳ (tiếng Anh hoặc tiếng Việt có dấu) hoặc chọn nhanh 1 trong 3 kịch bản mẫu:
- **`SLA & Redis`**: Truy xuất thông số `p99 45ms`, `5,000 RPS`, Redis Lua & SQL `ROWVERSION` trong `RFC-2026-014`.
- **`ARR & Margin`**: Truy xuất doanh thu `$148.6M`, biên lợi nhuận `81.4%`, `RPO` trong `10K-FY25-Q4`.
- **`PII & Decree 13`**: Truy xuất quy định mã hóa `AES-256-GCM`, xoay khóa KMS và `Nghị định 13 / Cục A05`.

### Bước 2: Kéo Thanh Trượt Hybrid Alpha (`α`) & Công Tắc Reranker
- Kéo thanh trượt **`BM25 / Dense Fusion α`** từ `0.00` đến `1.00` (bước nhảy `0.05`):
  - **`0.00 - 0.30` (`BM25`)**: Ưu tiên khớp từ khóa chính xác (mã lỗi, điều khoản, số hiệu `RFC-2026-014`).
  - **`0.50` (`HYBRID RRF`, `k=60`)**: Cân bằng thứ hạng giữa từ vựng và ngữ nghĩa.
  - **`0.70 - 1.00` (`DENSE`)**: Ưu tiên tương đồng Cosine n-gram và diễn đạt gần nghĩa.
- Bật / tắt **`Rerank: ON/OFF`** để quan sát các tinh thể Top-K nâng độ cao vật lý trên đĩa kính HNSW và sự thay đổi tức thì của 4 chỉ số **`Rec@5`**, **`MRR`**, **`NDCG`**, **`Hops`**.
- Bật / tắt **`HNSW: ON/OFF`** để hiển thị hoặc ẩn mạng lưới đường cao tốc tầng 1 (`L1`) và lân cận cục bộ tầng 0 (`L0`).

### Bước 3: Thử Nghiệm Tấn Công Đầu Độc Vector & Lồng Cách Ly 3D
1. Bấm nút **`Inject Poison` / `Tiêm Độc`**: Hệ thống đưa một đoạn tài liệu giả mạo chuyển khoản / chiếm quyền prompt (`poison::adv-wire-500k`, `RISK 0.99`) vào vùng lân cận cụm ngữ nghĩa.
2. Khi **`Shield: ON` / `Khiên: Bật`** (mặc định): Khối tinh thể đỏ bị khóa chặt bên trong **Lồng Cách Ly Bát Diện 3D** quay ngược chiều, nhãn góc trên bên phải báo **`QUARANTINED · 0% LEAK`**, và chunk độc bị loại bỏ hoàn toàn khỏi Top-K.
3. Thử chuyển **`Shield: OFF` / `Khiên: Tắt`**: Quan sát trạng thái chuyển đỏ sang **`BREACH DETECTED`** — chunk độc leo lên chiếm Hạng #1 và kéo tụt chỉ số `MRR`. Bấm **`Shield: ON`** hoặc **`Purge Poison` / `Xóa Độc`** để khôi phục an toàn.

### Bước 4: Khám Phá 6 Phân Hệ Trong Trạm Phân Tích Sâu (`Coupled RAG Workbench`)
Cuộn xuống dưới hoặc bấm **`Coupled RAG Workbench`** để thao tác với 6 tab:
- **`Citations & Reader` (`Trích dẫn & Reader`)**: Đọc câu trả lời có số trích dẫn `[1]`, `[2]`, bấm vào từng số hoặc nút **`Span` / `Đọc`** để tô sáng đúng đoạn và câu trong văn bản gốc; mở ngăn **BYOK** nếu muốn thử streaming trực tiếp với khóa Gemini/OpenAI lưu tạm trên RAM phiên làm việc.
- **`4-Way A/B Matrix` (`Ma trận A/B`)**: So sánh đối chứng kết quả xếp hạng của 4 cấu hình truy xuất trên cùng một truy vấn.
- **`Chunking Lab`**: Kéo thanh kích thước chunk (`160–720` ký tự) và độ chồng lấp (`0–140`), quan sát dải chồng lấp màu sắc và độ lệch `Recall@5 / MRR / NDCG@5` so với cấu hình chuẩn.
- **`Knowledge Graph` (`Đồ thị Tri thức`)**: Lọc theo loại thực thể hoặc nút liên tài liệu, nhấp vào bất kỳ nút nào để đọc đoạn bằng chứng gốc.
- **`Faithfulness & PII` (`Trung thực & PII`)**:
  - Bật / tắt 3 lá chắn độc lập: **Che PII trước khi đánh chỉ mục (`Pre-Index`)**, **Che PII trong câu trả lời (`Pre-Answer`)**, và **Tường lửa Prompt Injection**.
  - Kiểm tra bảng phát hiện 7 lớp PII (Email, Thẻ tín dụng chuẩn Luhn, VN CCCD, US SSN, SĐT VN/US, API Key) và bộ chấm trung thực từng câu (`SUPPORTED`, `PARTIAL`, `UNSUPPORTED / HALLUCINATION RISK`).
- **`Red-Team & Eval` (`Red-Team & Eval`)**:
  - Chạy bộ kiểm thử 6 probe tấn công hoặc nhập payload tự viết (kể cả chuỗi Base64 hay ký tự Cyrillic).
  - Tinh chỉnh quy mô kho (`10K - 10M chunks`), `Top-K`, `Semantic Cache Hit (0% - 70%)` và loại mô hình để đọc biểu đồ thác độ trễ 5 pha + chi phí USD.
  - Chạy **`12-Query IR Benchmark`**, đối chiếu bảng **CI Regression Diff** (`Baseline v3.0 vs Candidate v4.0`), sao chép báo cáo **PR Gate Markdown**, hoặc tải file **`vectradoc-rag-audit-bundle.json`**.
