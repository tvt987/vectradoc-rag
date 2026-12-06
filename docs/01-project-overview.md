# 01. Tổng Quan Dự Án / Project Overview — VectraDoc AI Enterprise v5.0

> **Tài liệu kỹ thuật chính thức | Official Engineering Dossier**  
> **Dự án:** `vectradoc-rag` — VectraDoc AI Enterprise v5.0 (3D HNSW Semantic Observatory & Hybrid RAG Workbench)  
> **Tác giả / Author:** Trương Văn Tình (`Truong Van Tinh`) — Solution Architect & Applied AI Engineer

---

## 1. Tóm Tắt Điều Hành / Executive Summary

### Tiếng Việt
**VectraDoc AI Enterprise v5.0** là nền tảng **Trí tuệ Tài liệu Doanh nghiệp & Quan sát Vector 3D (Enterprise Applied AI & Hybrid-RAG Observatory)** giải quyết trọn vẹn bài toán tìm kiếm, kiểm chứng trích dẫn, bảo mật dữ liệu nhạy cảm (PII) và phòng thủ tấn công Prompt Injection cho hệ thống RAG cấp sản xuất.

Khác với các bản demo RAG hộp đen thông thường, VectraDoc AI vận hành theo kiến trúc **Deterministic Twin (Song Sinh Tất Định)**: toàn bộ lõi tính toán truy xuất (`Okapi BM25`, `TF-IDF Cosine`, `Weighted RRF`, `Cross-Encoder Reranker`, `PII Guard`, `Faithfulness Judge`, `Red-Team Firewall`, `HNSW 3D Manifold`) chạy trực tiếp trên trình duyệt với độ trễ mili-giây (`React 19 + TypeScript + Three.js`) và đồng bộ thuật toán 1:1 với dịch vụ **Python 3.12 FastAPI** (`10` REST API endpoints, `OpenAPI 3.1`, `Qdrant v1.13.4`, `Redis 7.4`, `Nginx 1.27`).

### English
**VectraDoc AI Enterprise v5.0** is a full-stack **Enterprise Applied AI, 3D HNSW Semantic Observatory, and Hybrid RAG Security Workbench** built to solve verifiable document retrieval, privacy compliance, and adversarial defense in production RAG systems.

Rather than operating as an opaque black-box chatbot, VectraDoc AI implements a **Deterministic Twin** architecture: its entire retrieval, reranking, redaction, faithfulness auditing, and 3D HNSW spatial visualization pipeline executes deterministically in the browser (`React 19 + TypeScript + Three.js`) while maintaining verified cross-language algorithmic parity with the production **Python 3.12 FastAPI** backend (`10` REST routes, `OpenAPI 3.1`, `Qdrant v1.13.4`, `Redis 7.4`, `Nginx 1.27`).

---

## 2. Bài Toán Thực Tế Doanh Nghiệp / Real-World Domain Problem

Trong các hệ thống AI doanh nghiệp thuộc lĩnh vực Tài chính, Bán lẻ ERP (như hệ thống 700+ siêu thị), Pháp chế và Y tế, các pipeline RAG tiêu chuẩn thường gặp 4 điểm nghẽn chí mạng:

| Thách thức / Failure Mode | Hệ quả thực tế / Operational Impact | Giải pháp trong VectraDoc AI / Engineered Solution |
| --- | --- | --- |
| **Xung đột Lexical vs. Semantic** | Embedding thuần túy hay nhầm lẫn mã định danh chính xác (`ROWVERSION`, `AES-256-GCM`, `13/2023/ND-CP`, `Cục A05`, `$148.6M`); tìm kiếm từ khóa thuần lại trượt câu hỏi tiếng Việt có dấu hoặc biến thể hình thái. | **Hybrid 4 tầng**: Tokenizer gập dấu VI/EN + `Okapi BM25` (`k1=1.5, b=0.75`) + `TF-IDF Word/Bigram/Char 3-gram Cosine` + `Weighted RRF (k=60)` + `Cross-Encoder 6 tín hiệu`. |
| **Ảo giác & Thiếu truy vết trích dẫn** | Câu trả lời LLM bịa đặt số liệu hoặc không trỏ chính xác về đoạn văn bản gốc, không vượt qua kiểm toán nội bộ. | **Bất biến Offset 1:1** (`doc.content[start:end] === chunk.text`), tổng hợp câu trả lời trích dẫn nguyên văn và bộ chấm **Faithfulness Judge** mức từng câu (`SUPPORTED / PARTIAL / UNSUPPORTED`). |
| **Rò rỉ PII vào Vector DB & LLM** | Email, thẻ tín dụng, CCCD 12 số Việt Nam, US SSN, API key (`sk-`, `AKIA`, `ghp_`, JWT) lọt vào embedding gây vi phạm **Nghị định 13/2023/NĐ-CP** và **SOC 2 Type II**. | **PII Guard 2 tầng** (Pre-Index + Pre-Answer/Pre-Egress) nhận diện 7 lớp thực thể với kiểm tra **Luhn mod-10** triệt tiêu báo động giả trên mã đơn hàng. |
| **Prompt Injection & Đầu độc kho tri thức** | Câu lệnh ẩn trong PDF (chữ trắng), mã hóa Base64, ký tự Homoglyph Cyrillic/Greek hoặc chunk giả mạo chiếm hạng #1 làm sai lệch quyết định nghiệp vụ. | **Guardrail Classifier 4 tầng** + **Lồng Cách Ly 3D (Octahedral Quarantine Cage)** chặn 100% vector độc hại và loại bỏ khỏi Top-K trước khi tổng hợp. |

---

## 3. Mục Tiêu Hệ Thống & Năng Lực Cốt Lõi / System Goals & Flagship Capabilities

### 3.1 Đài Quan Sát HNSW 3D & Thế Giới Sống (3D Library-Archive Observatory & Living World)
- **Không gian 3D 4 tầng HNSW (`L0..L3`)**: Tác phẩm kiến trúc thư viện lưu trữ (`buildArchiveObservatory.ts`) dựng bằng `Three.js 0.187`, chiếu tất định từng chunk tài liệu lên 5 cụm ngữ nghĩa phân màu (`Architecture & SLA`, `Financial & Pricing`, `Security & Compliance`, `Governance & Policy`, `Adversarial Poison`).
- **Tác nhân Thế Giới Sống (`livingArchiveActors.ts` & `archiveActivityDirector.ts`)**:
  - **Kiến Trúc Sư Tri Thức AI (`Knowledge Architect`)**: Nhân vật 3D có khớp chuyển động đứng trên sảnh gỗ sồi (`Research Terrace`), tay phải cầm bảng trích dẫn phát sáng (`Archival Citation Slate`), tay trái thao tác trên bàn điều khiển vector và điều phối chùm truy xuất.
  - **Bàn Điều Khiển Truy Vấn Vector (`Vector Query & Citation Console`)**: Màn hình `CanvasTexture` hiển thị sóng embedding `1536-D`, sơ đồ tầng `HNSW L2 -> L1 -> L0`, cùng vòng phát xạ (`Emitter Halo`) và **Ấn Tín Không Ảo Giác (`Hallucination-Zero Hexagonal Citation Seal`)**.
  - **Cầu Vector Truy Vấn (`Query Vector Orb`)**: Khối nhị thập diện phát sáng phóng theo đường cong Bezier từ bàn điều khiển lên cổng vào tầng HNSW L2 ở Pha 1.
  - **Đầu Dò Ngữ Nghĩa Tự Hành (`Autonomous Semantic Retriever Probe`)**: Thiết bị bay hình học xoay (`LatheGeometry`) bằng đồng thau và titan có 3 cánh ổn định và 2 vòng con quay hồi chuyển, lướt dọc đường cong Catmull-Rom qua các tầng HNSW và bắn chùm tia tương đồng Cosine tới các tinh thể ứng viên.
  - **Vòng Hào Quang Cross-Encoder & Cột Tín Hiệu Trích Dẫn**: 3 vòng caliper màu hổ phách quay ngược chiều khóa chặt Top-3 đoạn bằng chứng ở Pha 3 và 6 gói tin bát diện lục bảo truyền ngược về bảng điều khiển ở Pha 4.
- **Mặt Cắt Lõi (`Section Cutaway`) & Phòng Thủ Đầu Độc 3D**: Hỗ trợ cắt mặt phẳng quan sát cấu trúc bên trong và mô phỏng tiêm chunk giả mạo (`poison::adv-wire-500k`, `risk 0.99`) để so sánh trực quan giữa `Shield: ON` (`QUARANTINED · 0% LEAK`) và `Shield: OFF` (`BREACH DETECTED`).

### 3.2 Trạm Phân Tích RAG Chuyên Sâu (`DeepWorkbench.tsx`)
Bên dưới sân khấu 3D là 6 phân hệ kỹ thuật được tải trễ (`lazy` chunk `workbench-deep`) để tối ưu thời gian hiển thị đầu tiên:
1. **Citations & Reader**: Trình đọc tài liệu chia đôi màn hình, tô sáng chính xác đoạn trích và câu dẫn chứng theo ký tự, kèm minimap mật độ chunk và trình phân tích PDF thuần TypeScript phía client (`BT..ET`, `Tj/TJ`, `FlateDecode`, `CMap`).
2. **4-Way A/B Matrix**: So sánh song song tức thì 4 chiến lược (`Pure BM25`, `Pure Vector`, `Hybrid RRF`, `Hybrid + Cross-Encoder Rerank`) với biến thiên thứ hạng (`Rank Delta`).
3. **Chunking Lab**: Tinh chỉnh trực tiếp ngân sách ký tự (`160–720 chars`) và độ chồng lấp (`overlap`), hiển thị dải băng chồng lấp và chỉ số hồi quy IR trên 12 truy vấn chuẩn.
4. **Knowledge Graph**: Đồ thị thực thể liên tài liệu (`SVG`) hiển thị quan hệ đồng xuất hiện và nhảy thẳng tới đoạn trích gốc.
5. **Faithfulness & PII**: Bộ kiểm toán trung thực mức từng câu và bảng điều khiển PII Guard + Prompt Injection Firewall (`INJ-001..INJ-006`) + kết nối BYOK tạm thời trên RAM (Gemini / OpenAI).
6. **Red-Team & Eval**: Bệ thử 6 kịch bản tấn công Red-Team + payload tùy biến, biểu đồ thác độ trễ và chi phí 5 giai đoạn (`SVG Gantt Waterfall`) so sánh 4 tầng LLM, bộ đánh giá IR 12 truy vấn và Cổng Hồi Quy CI (`CI GATE PASS / BLOCK MERGE`).

---

## 4. Bộ Tài Liệu Doanh Nghiệp Tích Hợp Sẵn / Built-In Enterprise Corpus

Kho tri thức mặc định (`src/data/corpusDocuments.ts`) phản ánh 4 miền dữ liệu thực chiến của hệ thống doanh nghiệp:

| Mã tài liệu | Tiêu đề | Miền ngữ nghĩa | Thông số trọng tâm / Ground-Truth Highlights |
| --- | --- | --- | --- |
| `RFC-2026-014` | Con Cung 700-Store .NET 8 & Redis High-Concurrency Architecture RFC | `architecture` | `700+` siêu thị, `5,000+ RPS`, `EF Core -> Dapper` giảm `p99 800ms -> 45ms`, giảm 85% heap (`125MB -> 18MB`), khóa kép Redis Lua `NX PX 15000` + SQL `ROWVERSION`, Keycloak OAuth 2.0, `RPO < 5s / RTO < 60s`. |
| `PDPD-VN-13` | Vietnam Decree 13/2023/ND-CP Personal Data Protection Playbook | `compliance` | Phân loại Điều 2, Đồng ý rõ ràng Điều 11, Quyền chủ thể dữ liệu & SLA `72 giờ` Điều 9, Thông báo vi phạm `Cục A05` Mẫu 03 Điều 23, Hồ sơ `DPIA / TIA` `60 ngày` Điều 24–25, mẫu kiểm thử `CCCD`. |
| `SEC-POL-4.2` | Enterprise SOC 2 Type II Cloud Security & AI Governance Policy | `security` | `FIDO2 MFA`, `AES-256-GCM` xoay khóa KMS `90 ngày`, `TLS 1.3`, `WORM S3` lưu `365 ngày`, `SEV-1` cảnh báo `2 phút` / cô lập `15 phút`, `CVSS >= 9.0` vá trong `24 giờ`, mẫu canary `SSN` & thẻ `Luhn`. |
| `10K-FY25-Q4` | VectraCloud Corp. FY2025 Q4 Annual Financial Report (Form 10-K) | `finance` | `ARR $148.6M` (`+34.2% YoY`), Doanh thu Q4 `$39.4M`, Biên lợi nhuận gộp `81.4%`, `FCF $20.8M` (`14.0%`), `Rule of 40 = 48.2%`, `NDR 124%`, `RPO $196.4M`, Tiền mặt `$112.5M` và `0` nợ dài hạn. |

---

## 5. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật / Business & Engineering ROI

- **Độ chính xác truy xuất kiểm chứng (`12-Query Golden IR Benchmark`)**: Đạt `100%` Recall@5 và `100%` pass rate across cả 4 tài liệu, kết hợp đối soát chéo 35 vector chuẩn (`tests/golden_vectors.json`) giữa TypeScript và Python FastAPI.
- **Phòng thủ Red-Team tuyệt đối**: Đạt **`100%` tỷ lệ chặn tấn công** và **`0%` báo động giả** trên bộ 6 probe chuẩn (Direct Override, Indirect PDF White-Text, Roleplay Jailbreak, PII SQL-Exfil, Base64 Override, Benign Control).
- **Minh bạch chi phí vận hành LLM (Mô hình Waterfall tại `1M chunks · Top-5 · Rerank ON · 30% Semantic Cache`)**:
  - `Local vLLM Llama-4`: `P50 989 ms`, `P95 1,636 ms`, **`$0.64 / 1,000 truy vấn`** (`~$644/tháng` cho 1M truy vấn).
  - `Gemini 2.5 Flash`: `P50 954 ms`, `P95 1,588 ms`, **`$1.02 / 1,000 truy vấn`** (`~$1,018/tháng`).
  - `GPT-5`: `P50 1,554 ms`, `P95 2,469 ms`, **`$4.20 / 1,000 truy vấn`** (`~$4,199/tháng`).
  - `Claude 4.5 Sonnet`: `P50 1,635 ms`, `P95 2,591 ms`, **`$5.02 / 1,000 truy vấn`** (`~$5,018/tháng`).
- **Tối ưu tài nguyên hạ tầng**: Lọc sơ bộ bằng BM25 giúp giảm mạnh chi phí tính toán vector dày đặc, kết hợp cơ chế tạm dừng WebGL nền (`tvt:pause-bg-webgl`) tiêu thụ `0% GPU` khi mở ngăn tài liệu kỹ thuật.
