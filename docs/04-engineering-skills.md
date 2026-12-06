# 04. Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> **Hồ sơ năng lực Solution Architect & Principal/Senior Engineer**  
> Tổng hợp các kỹ năng kiến trúc, toán học AI, đồ họa 3D, bảo mật ứng dụng, tối ưu hiệu năng và kỷ luật kiểm thử được chứng minh trực tiếp bằng mã nguồn thực thi trong `vectradoc-rag`.

---

## 1. Ma Trận Năng Lực Tổng Quan / Core Competency Matrix

| Lĩnh vực kỹ thuật / Engineering Domain | Mức độ / Level | Bằng chứng trực tiếp trong mã nguồn (`vectradoc-rag`) | Giá trị sản xuất / Production Impact |
| --- | --- | --- | --- |
| **Solution Architecture & Cross-Language Parity** | Solution Architect | `src/engines/*` + `backend/vectradoc_api/*` + `tests/golden_vectors.json` + `docs/ADR-001`, `ADR-002`, `openapi.yaml` | Kiến trúc song sinh tất định TS/Python giảm rủi ro lệch hành vi giữa prototype client và API production. |
| **Applied AI & Information Retrieval Math** | Principal / Senior | `hybridRetrievalEngine.ts`, `chunkingEngine.ts`, `citationSynthesisEngine.ts`, `faithfulnessEngine.ts`, `evalHarnessEngine.ts` | Cài đặt từ gốc BM25, L2 Cosine n-gram, RRF `k=60`, two-pointer proximity reranking và chấm trung thực mức câu. |
| **AI Security, Privacy & Red-Teaming (AppSec)** | Principal / Senior | `piiGuardEngine.ts`, `ragSecurityRegressionEngine.ts`, `byokLlmEngine.ts`, `nginx.conf`, `index.html` | Phòng thủ 100% probe tấn công (Base64/Homoglyph/PDF white-text), 0% FP, tuân thủ Nghị định 13 & SOC 2 Type II. |
| **Real-Time 3D Graphics & GLSL Shaders** | Senior / Specialist | `buildArchiveObservatory.ts`, `livingArchiveActors.ts`, `glslShaderLibrary.ts`, `proceduralPbrFoundry.ts`, `proceduralPmrem.ts` | Xây dựng không gian 3D PBR + 5 GLSL shader + nhân vật 3D có khớp động + raycast mà không cần tải asset nặng. |
| **Browser Performance & Anti-Lag Runtime** | Principal / Senior | `studioStageRuntime.ts`, `wave9Smoothness.ts`, `vite.config.ts`, `App.tsx` | 0 PointLights, WebGL2 `fenceSync`, SwiftShader pacing 145ms, ngủ đông 0% GPU (`tvt:pause-bg-webgl`), code-splitting chuẩn. |
| **Full-Stack DevOps, Testing & CI Quality Gates** | Senior / Lead | 17 Vitest suites, `backend/tests/*` (Pytest), `docker-compose.yml`, `Dockerfile`, `.github/workflows/deploy.yml` | Bảo vệ chất lượng đa tầng: Unit test, Golden-Vector Parity, Backend API, CI Merge Gate và Playwright Visual QA. |

---

## 2. Kiến Trúc Hệ Thống Doanh Nghiệp & Hợp Đồng API (System Architecture)
- **Deterministic Twin & Algorithmic Parity**: Thiết kế hệ engine thuần túy (pure functional modules) chạy không phụ thuộc DOM trên TypeScript và tái lập chính xác trên Python 3.12 FastAPI, khóa cứng bằng bộ 35 vector chuẩn (`goldenVectorsParity.test.ts` và `test_golden_vectors_parity.py`).
- **API Contract & Documentation Discipline**: Xuất đặc tả **OpenAPI 3.1** (`docs/openapi.yaml`) cho toàn bộ 10 endpoint REST, kèm các tài liệu quyết định kiến trúc **ADR-001** (Hybrid BM25/RRF) và **ADR-002** (Zero-Leak PII Guardrails).
- **Concurrency & Container Orchestration**: Đồng bộ hóa truy cập bộ nhớ kho tài liệu trong FastAPI bằng `threading.RLock` (`WorkspaceStore`); đóng gói hạ tầng đa container qua `docker-compose.yml` tích hợp healthcheck đầy đủ cho `web` (Nginx), `api` (FastAPI), `qdrant` (`v1.13.4`) và `redis` (`7.4-alpine` bật AOF + chính sách `allkeys-lru`).

## 3. Toán Học Truy Xuất Thông Tin & Xử Lý Ngôn Ngữ (IR & Applied AI)
- **Từ điển & Phân tách song ngữ VI/EN (`tokenizer.ts`)**: Xử lý Unicode `NFD` gập dấu tiếng Việt (kể cả chuyển đổi đặc thù `đ/Đ -> d`), bảo toàn mã kỹ thuật kép (`13/2023/nd-cp`, `aes-256-gcm`, `.NET -> dotnet`), lọc stopword song ngữ và sinh word bigrams + character 3-grams.
- **Bất biến trích dẫn nguyên văn (`chunkingEngine.ts`, `citationSynthesisEngine.ts`)**: Giữ nguyên chỉ số ký tự gốc `[startOffset, endOffset]` cho mọi chunk và câu trích dẫn; tổng hợp câu trả lời theo đa dạng hóa MMR và đối chiếu tự động mọi con số/đơn vị (`$148.6M`, `45ms`, `72 hours`) bằng `auditClaimsAgainstSources`.
- **Phân tích định dạng nhị phân thuần TypeScript (`pdfParserEngine.ts`)**: Tự phân giải luồng tài liệu PDF phía client (`BT..ET`, toán tử `Tj/TJ`, giải nén `FlateDecode` và bảng ánh xạ ký tự `CMap`) mà không cần gửi tài liệu mật của doanh nghiệp lên máy chủ ngoài.
- **Đánh giá IR định lượng (`evalHarnessEngine.ts`, `chunkingLabEngine.ts`, `strategyComparatorEngine.ts`)**: Tính chuẩn xác `Precision@3`, `Recall@5`, `MRR`, `NDCG@5`, phân tích độ nhạy kích thước chunk và cổng hồi quy CI tự động chặn merge nếu `Faithfulness` giảm quá `1.0%` hoặc `Hallucination` vượt `2.0%`.

## 4. An Ninh AI, Quyền Riêng Tư & Phòng Thủ Ứng Dụng (AI Security & AppSec)
- **Kiến trúc Zero-Leak PII (`piiGuardEngine.ts`)**: Cài đặt kiểm tra tổng kiểm **Luhn mod-10** kết hợp tiền tố IIN và độ ưu tiên giải quyết trùng lặp 7 lớp thực thể (API Keys, Credit Cards, Email, US SSN, VN CCCD, VN/US Phones) cho cả hai giai đoạn Pre-Index và Pre-Egress.
- **Red-Teaming & Chống vượt rào tinh vi (`ragSecurityRegressionEngine.ts`)**: Xây dựng bộ giải mã **Base64 UTF-8** an toàn trình duyệt, bảng khử nhiễu **Homoglyph Cyrillic/Greek** (26 ký tự giả mạo) và xóa ký tự độ rộng bằng 0 (`U+200B..U+FEFF`), phát hiện cả tấn công trực tiếp lẫn gián tiếp (chữ trắng trong PDF).
- **Bảo mật tầng trình duyệt & Reverse Proxy (`index.html`, `nginx.conf`, `ProjectDocsDrawer.tsx`)**: Thực thi Strict OWASP CSP (`script-src 'self'`, `object-src 'none'`), loại bỏ tuyệt đối `dangerouslySetInnerHTML`/`innerHTML`, cô lập khóa BYOK trên RAM phiên làm việc qua HTTP header, và chống CSV Formula Injection khi xuất dữ liệu kiểm toán.

## 5. Đồ Họa 3D Thời Gian Thực, Hình Học & Đạo Diễn Chuyển Động (`Three.js` / GLSL)
- **Lập trình Shader GLSL WebGL2 (`glslShaderLibrary.ts`)**: Tự viết 5 shader tùy biến gồm hiệu ứng kính khắc tọa độ địa tầng HNSW có phản xạ Schlick Fresnel và sóng sonar lan tỏa từ truy vấn, chùm tia RRF động, trường thể tích, mặt cắt lõi và sóng xung kích cổng cách ly.
- **Tổng hợp vật liệu PBR & IBL bằng thuật toán (`proceduralPbrFoundry.ts`, `proceduralPmrem.ts`)**: Tạo 6 bộ texture PBR đầy đủ (albedo, normal, roughness, metalness) cho đá travertine, gỗ sồi/óc chó, đồng thau, titan và bàn quang học cùng 2 môi trường PMREM ánh sáng ngày/đêm, tiết kiệm hàng chục megabyte băng thông tải tài nguyên.
- **Động học nhân vật & Đạo diễn trạng thái (`livingArchiveActors.ts`, `archiveActivityDirector.ts`)**: Lắp ghép mô hình 3D phân cấp cho Kiến Trúc Sư Tri Thức AI (khớp vai, khuỷu tay, cổ, đầu, bảng trích dẫn), Đầu Dò `LatheGeometry` có vòng con quay, quỹ đạo Bezier bậc 2 và nội suy Catmull-Rom đồng bộ theo máy trạng thái 4 pha.
- **Kiểm định tầm nhìn hình học (`computeHeroLineOfSight`)**: Thiết kế thuật toán 5 tia stencil kiểm tra đường ngắm từ camera tới tâm khối hero đảm bảo vật thể chính không bao giờ bị tường kiến trúc che khuất.

## 6. Kỹ Thuật Tối Ưu Hiệu Năng 60 FPS & Kiến Trúc Giao Diện (Performance & UI/UX)
- **Kỷ luật Render Runtime (`studioStageRuntime.ts`)**: Loại bỏ toàn bộ `PointLight`, gom lô tinh thể bằng `InstancedMesh`, tái sử dụng bể bộ nhớ scratch không cấp phát rác trong `rAF`, quản lý backpressure bằng WebGL2 `fenceSync`, và tự động ngủ đông vòng lặp dựng hình qua sự kiện `tvt:pause-bg-webgl`.
- **Quản trị vòng đời tài nguyên GPU (`DisposableRegistry`)**: Thu hồi 100% geometry, material, texture, PMREM target, `ResizeObserver`, `IntersectionObserver` và event listener khi unmount nhằm tránh rò rỉ VRAM.
- **Trải nghiệm người dùng không rào cản**: Chống chiếm quyền cuộn trang (`controls.enableZoom = false`, chỉ zoom khi giữ `Ctrl/Meta/Alt`), hỗ trợ `prefers-reduced-motion`, song ngữ `EN / VI` nhất quán, và tương thích hoàn toàn bố cục di động `390px` lẫn màn hình lớn `1440px` với `0px` tràn ngang.

## 7. Kỷ Luật Kiểm Thử & CI/CD (Verification Rigor)
- **Tự động hóa kiểm thử đa lớp**:
  - Frontend: `npm test` (Vitest) kiểm định mọi engine toán học, bảo mật, hoạt cảnh 3D, đối soát chéo golden vectors và tính toàn vẹn của 4 tài liệu kỹ thuật.
  - Type Safety & Bundle Gate: `npm run build` (`tsc -b && vite build`) bắt lỗi kiểu tĩnh và kiểm soát kích thước gói tải đầu tiên.
  - Backend: `pytest backend/tests` xác minh 10 route FastAPI và tính hợp lệ của `docs/openapi.yaml`.
  - Visual & E2E QA: Kịch bản Playwright trên Chromium SwiftShader kiểm tra tự động `0` lỗi console/pageerror, `0px` tràn ngang desktop & mobile, thao tác mở drawer và chuyển đổi cả 4 tab tài liệu.
- **Triển khai liên tục (`deploy.yml`)**: Quy trình GitHub Actions tách 2 job `build-and-test` và `deploy` lên GitHub Pages, bảo đảm mọi bản phát hành đều đi qua cổng kiểm thử xanh 100%.
