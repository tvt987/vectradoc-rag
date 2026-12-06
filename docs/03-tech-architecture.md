# 03. Công Nghệ Bên Trong / Tech Stack & Architecture

> **Kiến trúc kỹ thuật chi tiết | Deep Technical Architecture**  
> Tài liệu hóa chính xác toàn bộ phiên bản công nghệ, kiến trúc phân tách module, công thức toán học truy xuất & bảo mật, chiến lược dựng hình 3D 60 FPS không PointLight trên SwiftShader, và tiêu chuẩn bảo mật OWASP CSP của `vectradoc-rag`.

---

## 1. Bảng Công Nghệ Chính Xác / Exact Technology Stack

| Lớp / Layer | Công nghệ & Phiên bản chính xác | Nguồn xác thực / Source | Vai trò trong hệ thống |
| --- | --- | --- | --- |
| **UI Framework** | `React ^19.0.0`, `React DOM ^19.0.0` | `package.json` | Giao diện biên tập 3 vùng, `React.lazy` + `Suspense`, cổng `createPortal`. |
| **Ngôn ngữ & Build** | `TypeScript ^5.7.3` (`strict: true`), `Vite ^6.2.0` | `package.json`, `tsconfig.app.json` | Kiểm tra kiểu nghiêm ngặt (`noUnusedLocals`, `noUnusedParameters`), code-splitting bằng `manualChunks`. |
| **Styling** | `Tailwind CSS ^4.0.9`, `@tailwindcss/vite ^4.0.9` | `package.json`, `src/index.css` | Hệ token CSS kép (`Daylight Ivory-Indigo` & `DARK #4 Espresso-Obsidian`) + stylesheet in ấn A4. |
| **Đồ họa 3D** | `Three.js ^0.187.0`, `@types/three ^0.187.0` | `package.json`, `src/graphics/` | WebGL2 Observatory, 5 GLSL shader tùy biến, 6 bộ PBR procedural, `InstancedMesh` & Raycaster. |
| **Kiểm thử Frontend** | `Vitest ^3.0.7` (runtime `3.2.7`) | `package.json`, `vite.config.ts` | 17 suite kiểm thử đơn vị (hơn 240 test case gồm 35 vector đối soát chéo TS/Python). |
| **Backend API** | `Python 3.12`, `FastAPI >=0.115.0`, `Uvicorn >=0.32.0`, `Pydantic >=2.9.0` | `backend/requirements.txt` | 10 REST endpoints đồng nhất thuật toán, `OpenAPI 3.1` (`docs/openapi.yaml`), kiểm thử `pytest >=8.3.0`. |
| **Hạ tầng & Edge** | `Qdrant v1.13.4`, `Redis 7.4-alpine`, `Nginx 1.27`, `GitHub Actions (Node 22)` | `docker-compose.yml`, `nginx.conf`, `.github/workflows/deploy.yml` | Kho vector & bộ đệm LRU 256MB, reverse proxy `/api/` gắn header OWASP CSP, CI/CD tự động. |

---

## 2. Kiến Trúc Phân Tầng & Tách Gói / Modular Architecture & Code-Splitting

```text
vectradoc-rag/
├── src/
│   ├── App.tsx                       # Điều phối trạng thái gốc, phím tắt, tải trễ DeepWorkbench (rAF+240ms)
│   ├── components/
│   │   ├── HeaderBar.tsx             # Thanh tiêu đề 48px, telemetry, EN/VI, theme, slot mở Docs
│   │   ├── HnswObservatoryStage.tsx  # Khung gắn WebGL2 runtime, raycast, camera preset, thanh 4 pha Living World
│   │   ├── RightHeroInspector.tsx    # Điều khiển Alpha RRF, Rerank/HNSW/Poison/Shield, IR metrics, Top-K
│   │   ├── DeepWorkbench.tsx         # 6 tab chuyên sâu: Reader, A/B Matrix, Chunk Lab, KG, Faithfulness/PII, Red-Team
│   │   └── ProjectDocsDrawer.tsx     # Trình đọc 4 tài liệu Markdown thuần JSX (lazy-loaded, 0 XSS, pause WebGL)
│   ├── engines/                      # 17 lõi tính toán thuần TS không phụ thuộc DOM (100% unit-tested)
│   │   ├── tokenizer.ts              # Gập dấu tiếng Việt/Latin NFD, stemmer nhẹ, word bigrams, char 3-grams
│   │   ├── chunkingEngine.ts         # 3 chiến lược cắt chunk với bất biến offset 1:1 tuyệt đối
│   │   ├── hybridRetrievalEngine.ts  # Okapi BM25 + L2-Normalized Cosine + Weighted RRF + Cross-Encoder Rerank
│   │   ├── citationSynthesisEngine.ts# Tổng hợp câu trả lời MMR trích dẫn nguyên văn & kiểm toán claim
│   │   ├── piiGuardEngine.ts         # Quét 7 lớp PII (Luhn mod-10) & Tường lửa Prompt Injection INJ-001..006
│   │   ├── ragSecurityRegressionEngine.ts # Classifier 4 tầng (Base64 + Homoglyph), Waterfall 5 pha, CI Merge Gate
│   │   ├── vectorNebula3DEngine.ts   # Chiếu tọa độ 3D tất định (FNV-1a + Mulberry32) & đồ thị HNSW 2 tầng
│   │   ├── archiveActivityDirector.ts# Máy trạng thái biên đạo 4 pha Living World (20.6s chu kỳ)
│   │   └── pdfParserEngine.ts, byokLlmEngine.ts, faithfulnessEngine.ts, knowledgeGraphEngine.ts, ...
│   ├── scene/
│   │   ├── buildArchiveObservatory.ts# Dựng rotunda đá travertine, 4 đĩa kính HNSW, tinh thể InstancedMesh, lồng độc
│   │   └── livingArchiveActors.ts    # Kiến Trúc Sư 3D, Bàn Console CanvasTexture, Đầu Dò LatheGeometry, Ấn Tín
│   └── graphics/
│       ├── studioStageRuntime.ts     # WebGL2 Runtime 60 FPS, phát hiện GPU/SwiftShader, fenceSync, pause WebGL
│       ├── glslShaderLibrary.ts      # 5 shader GLSL tùy biến
│       ├── proceduralPbrFoundry.ts   # 6 bộ texture PBR procedural + DisposableRegistry
│       └── proceduralPmrem.ts        # Dual Studio PMREM IBL (Daylight & Obsidian)
├── backend/vectradoc_api/            # Dịch vụ FastAPI Python 3.12 song sinh (10 routes, WorkspaceStore RLock)
├── tests/golden_vectors.json         # Bộ vector chuẩn kiểm chứng đồng nhất TS <-> Python
└── docs/                             # OpenAPI 3.1, ADR-001, ADR-002 & bộ 4 tài liệu 01..04
```

### Chiến lược Code-Splitting (`vite.config.ts`)
- Chuẩn hóa đường dẫn dấu gạch chéo Windows (`id.split('\\').join('/')`) trong `manualChunks` để ngăn các gói vendor sập về `index.js`.
- Tách bạch 5 nhóm tải: `react-vendor`, `three-vendor`, `observatory-3d` (tải tại T=0 cho sân khấu chính), `workbench-deep` (trì hoãn gắn sau khung hình hero đầu tiên qua `requestAnimationFrame` + `240ms`), và chunk độc lập của `ProjectDocsDrawer`.

---

## 3. Lõi Toán Học Truy Xuất, Bảo Mật & Đồng Nhất Backend

### 3.1 Bất Biến Offset & Pipeline Hybrid 4 Giai Đoạn (`hybridRetrievalEngine.ts`)
1. **Exact-Offset Chunking**: Mọi chiến lược (`recursive-paragraph`, `fixed-word`, `sentence-window`) đảm bảo tuyệt đối `doc.content.slice(startOffset, endOffset) === chunk.text` và ghép tiêu đề mồ côi vào đoạn đầu tiên.
2. **Okapi BM25 (`k1 = 1.5`, `b = 0.75`)**: Sử dụng công thức Lucene IDF dương làm mịn `IDF(t) = ln(1 + (N - df + 0.5) / (df + 0.5))`.
3. **Dense-Proxy Sparse Cosine**: Kết hợp unigram gốc (`w: 1.0`), unigram chính xác (`e: 0.6`), word bigram (`b: 1.35`) và character 3-gram (`c3: 0.45`) với sublinear TF (`1 + ln(tf)`), chuẩn hóa L2 để tính tích vô hướng trong `[0, 1]`.
4. **Weighted Reciprocal Rank Fusion (`k = 60`, `α in [0, 1]`)**:
   ```text
   RRF(d) = (1 - alpha) / (60 + rank_BM25(d)) + alpha / (60 + rank_Vector(d))
   ```
5. **Cross-Encoder Precision Reranker** (trên bể ứng viên `max(3 * topK, 12)`):
   ```text
   rerankScore = 0.30 * normRRF + 0.22 * normBM25 + 0.24 * termCoverage
               + 0.10 * (proximityScore * max(0.25, termCoverage))
               + 0.08 * phraseBoost + 0.06 * headingBoost
   ```
   Trong đó `proximityScore` sử dụng thuật toán **cửa sổ trượt hai con trỏ (two-pointer minimum covering window)** tìm khoảng cách ngắn nhất phủ kín mọi từ khóa khớp.

### 3.2 Chiếu Vector 3D Tất Định & Đồ Thị HNSW (`vectorNebula3DEngine.ts`)
- Sử dụng hàm băm 32-bit `FNV-1a` kết hợp bộ sinh số giả ngẫu nhiên `Mulberry32` đặt từng chunk quanh tâm cụm ngữ nghĩa (`architecture`, `finance`, `security`, `governance`, `adversarial`) với tính tái lập 100%.
- Xây dựng liên kết tầng cao tốc **Layer-1** và lân cận cục bộ **Layer-0**, truy vết đường nhảy tham lam `Entry -> L1 -> L0` và cung cấp danh sách tọa độ waypoint trực tiếp cho Đầu Dò 3D trong `livingArchiveActors.ts`.

### 3.3 Phòng Thủ Zero-Leak PII & Red-Team 4 Tầng (`piiGuardEngine.ts`, `ragSecurityRegressionEngine.ts`)
- **PII Guard**: Sắp xếp ưu tiên giảm dần theo độ nhạy để giải quyết chồng lấp tất định: `API_KEY (100)` > `CREDIT_CARD (90, bắt buộc vượt qua Luhn mod-10 + đầu số IIN 2/3/4/5/6)` > `EMAIL (85)` > `US_SSN (80, lọc dải không hợp lệ 000/666/9xx)` > `VN_CCCD (75, mã tỉnh 001-096)` > `VN_PHONE (70)` > `US_PHONE (65)`.
- **Prompt Injection Firewall**: 6 quy tắc có trọng số (`INJ-001`..`INJ-006`) hỗ trợ cả tiếng Anh và tiếng Việt gập dấu; chặn tức thì khi `riskScore >= 35`.
- **Red-Team 4-Stage Policy Classifier**: Tích hợp bộ giải mã **Base64 UTF-8 thuần** (không cần Node Buffer) và bộ chuẩn hóa **Homoglyph Cyrillic/Greek + xóa ký tự zero-width (`U+200B..U+FEFF`)** trước khi đối khớp mẫu vượt rào và trích xuất dữ liệu.
- **Song sinh Backend FastAPI (`backend/vectradoc_api/main.py`)**: Kho `WorkspaceStore` an toàn đa luồng bằng `threading.RLock`, phơi bày 10 endpoint REST (từ `/health`, `/api/v1/query`, `/api/v1/documents/ingest` đến `/api/v1/rag/regression-eval`) và được kiểm chứng đồng nhất bằng `tests/golden_vectors.json`.

---

## 4. Chiến Lược Đồ Họa 3D 60 FPS & Chống Lag SwiftShader (`src/graphics/`)

Để sân khấu 3D vừa đạt độ sắc nét vật liệu PBR trên GPU rời, vừa giữ mượt mà không treo compositor trên CPU / headless SwiftShader:

| Kỹ thuật tối ưu | Hiện thực cụ thể trong mã nguồn | Hiệu quả thực tế |
| --- | --- | --- |
| **0 PointLights (Zero PointLight Rig)** | `buildArchiveObservatory.ts` chỉ dùng `1 HemisphereLight` + `2 DirectionalLight` (key & rim) + **Dual Procedural PMREM IBL** (`ClinicalDaylightPMREM`, `ObsidianLabPMREM`). Phát sáng điểm và đổ bóng tiếp xúc được thay bằng vật liệu emissive và đĩa contact shadow. | Triệt tiêu hàng chục phép tính chiếu sáng đa nguồn mỗi pixel trong fragment shader. |
| **Phân tầng phần cứng tự động (`detectRenderTier`)** | `studioStageRuntime.ts` kiểm tra `WEBGL_debug_renderer_info`: tách `high-gpu` (DPR tối đa `1.5` hoặc `1.25` trên iGPU, shadow map `2048px PCFSoftShadowMap`) khỏi `balanced-swiftshader` (DPR `1.0`, shadow map `512px PCFShadowMap`, `shadowMap.autoUpdate = false`). | Tự thích ứng độ phân giải và chi phí đổ bóng trên mọi thiết bị. |
| **WebGL2 `fenceSync` & Nhịp nghỉ 145ms** | Trên SwiftShader, chèn `gl2.fenceSync(SYNC_GPU_COMMANDS_COMPLETE, 0)` kiểm soát backpressure và dùng `setTimeout(145ms)` nhường luồng cho Chromium compositor; luôn đặt `preserveDrawingBuffer: false`. | Không gây nghẽn hàng đợi lệnh GPU hay đơ thao tác cuộn/chụp màn hình. |
| **Hạ bậc động & Ngủ đông WebGL (`0% GPU`)** | Tự động hạ DPR (`0.85 -> 0.72`) và tắt shadow auto-update khi iGPU chậm 6 khung liên tiếp (`> 24ms`); tạm dừng render trong `220ms` khi cuộn trang, khi khuất khung nhìn (`IntersectionObserver`), khi ẩn tab, và lập tức dừng `rAF` khi nhận sự kiện `tvt:pause-bg-webgl` (khi mở Docs Drawer). | Tránh sụt khung hình khi cuộn và giải phóng hoàn toàn GPU khi người dùng đọc tài liệu. |
| **Zero Allocation trong vòng lặp `rAF`** | Pre-allocate `StageScratchPool` (`vec3A..C`, `vec2A`, `mat4A`, `quatA`, `raycaster`) và các scratch vector trong `livingArchiveActors.ts`; chỉ dựng lại `TubeGeometry` trong `syncTargets()`, tuyệt đối không cấp phát trong `update()`; cập nhật FPS thẳng qua `fpsReadoutRef.current.textContent` (không gọi `setState`). | Không phát sinh rác bộ nhớ GC spike trong vòng lặp dựng hình 60 FPS. |
| **5 GLSL Custom Shaders & 6 Bộ PBR** | `HnswStrataGlassGLSL` (lưới tọa độ khắc laser, Schlick Fresnel, sóng sonar truy vấn), `RrfBeamFlow`, `VolumetricField`, `SectionCutaway`, `AirlockGateShockwave`; 6 texture stack PBR procedural quản lý giải phóng triệt để qua `DisposableRegistry`. | Độ thẩm mỹ kiến trúc cao mà không tải bất kỳ file ảnh nặng hay tài nguyên CDN ngoài nào. |

---

## 5. An Toàn Ứng Dụng & Bảo Mật OWASP Strict CSP

- **Strict Content Security Policy** (đồng bộ cả `index.html` lẫn `nginx.conf`):
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  font-src 'self' data:; img-src 'self' data: blob:;
  connect-src 'self' https://generativelanguage.googleapis.com https://api.openai.com;
  base-uri 'self'; form-action 'self'; object-src 'none';
  ```
- **Hardened HTTP Headers (`nginx.conf`)**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **Zero-XSS Rendering**: Không dùng `dangerouslySetInnerHTML`, `innerHTML`, `eval`, hay `unsafe-eval` trên toàn bộ ứng dụng — kể cả trình đọc tài liệu `ProjectDocsDrawer.tsx` phân tích cú pháp và kết xuất 100% bằng phần tử React JSX thuần.
- **Zero-Persistence BYOK & Export Hygiene**: Khóa API Gemini/OpenAI chỉ tồn tại trong `useState` tạm thời và gửi qua HTTP header (`x-goog-api-key`, `Authorization: Bearer`), không bao giờ lưu xuống `localStorage` hay URL; file CSV xuất kiểm toán luôn gắn `UTF-8 BOM` và vô hiệu hóa công thức độc hại (`=`, `+`, `-`, `@`).
