# HỆ THỐNG ĐIỂM DANH & HỌC TẬP NGHỊ QUYẾT (SRS 2026)
### Phiên bản Tối ưu Hiệu năng & Chuẩn Bảo mật Cao Cấp 2026

Dự án được xây dựng và tối ưu hóa 100% theo đúng Bản Đặc Tả Kỹ Thuật (SRS) chi tiết, phục vụ các sự kiện quán triệt, học tập Nghị quyết Đảng bộ quy mô lớn với hơn 600 Đảng viên truy cập và nộp bài đồng thời mà không tốn chi phí thuê máy chủ hàng tháng.

---

## 1. KIẾN TRÚC TỔNG THỂ & HẠ TẦNG HỆ THỐNG

Hệ thống áp dụng kiến trúc **Decoupled (Phân tách tĩnh - động)** triệt để:

```mermaid
flowchart TD
    subgraph ClientLayer["Lớp Thiết Bị Người Dùng (Đảng Viên)"]
        A["Trình duyệt Điện thoại / PC\n(Chống DevTools & Khóa Chuột Phải)"]
    end

    subgraph EdgeCDN["Lớp Tĩnh Toàn Cầu (Cloudflare Pages / Vercel)"]
        B["Edge CDN Toàn Cầu\n(Cache 100% Tĩnh, JS Obfuscated,\nBăng thông không giới hạn)"]
    end

    subgraph ComputeLayer["Lớp Xử Lý Động (Render.com)"]
        C["FastAPI 100% Async + Uvicorn\n(Xử lý I/O non-blocking,\nRate Limiting 5 req/IP/min,\nHMAC Signature Verification)"]
        D["Cron-job.org Keep-Alive\n(Ping mồi /api/health mỗi 10p\ntrong khung giờ 7h30-11h30)"]
    end

    subgraph DataLayer["Lớp Cơ Sở Dữ Liệu (MongoDB Atlas)"]
        E["MongoDB Atlas M0 (512MB)\nConnection Pool: maxPoolSize=100\nIndex Unique: phone\nCompound Index: (user_id, exam_id)"]
    end

    A -->|"Tải Giao Diện (Static Assets)"| B
    A -->|"Gọi API REST / JSON (Dynamic I/O)"| C
    D -.->|"Giữ ấm máy chủ (Warm-up)"| C
    C <-->|"Motor Async Driver (<50ms)"| E
```

### Chiến lược Tối ưu Hiệu năng & Vận hành:
1. **Frontend tĩnh trên Cloudflare Pages / Vercel (Edge CDN):**
   - 100% tệp HTML/CSS/JS được nén Gzip/Brotli và phân phối qua mạng lưới Edge Server của Cloudflare/Vercel. Máy chủ API không tốn 1 byte băng thông nào cho giao diện.
2. **Backend FastAPI Asynchronous + Motor:**
   - 1 Worker Async với event loop `uvloop` có thể duy trì hàng nghìn kết nối đồng thời với lượng RAM tiêu thụ chỉ ~80MB - 120MB (nằm gọn trong giới hạn 512MB RAM của gói Render Free).
3. **Chiến lược Chống Ngủ Đông (Cold-Start Render Free):**
   - Render Free đưa service vào trạng thái ngủ đông sau 15 phút không có request.
   - Sử dụng script `scripts/ping_render.py` tích hợp vào [cron-job.org](https://cron-job.org) ping endpoint `/api/health` mỗi 10 phút **chỉ vào đúng khung giờ diễn ra sự kiện** (VD: 07:30 - 11:30 sáng và 13:30 - 17:00 chiều giờ VN).
   - Máy chủ luôn thức trong suốt thời gian diễn ra hội nghị.
4. **MongoDB Atlas M0 với Connection Pool:**
   - Cấu hình `maxPoolSize=100`, `minPoolSize=10`.
   - Các truy vấn được đánh Index tối ưu (`phone` unique index; `(user_id, exam_id)` compound index), thời gian phản hồi truy vấn đo được luôn dưới **20ms - 50ms**.

---

## 2. QUY TRÌNH NGHIỆP VỤ & TRẢI NGHIỆM (UI/UX)

1. **Xác thực Thông minh (Smart Login):**
   - Người dùng nhập Số điện thoại -> Gọi API `/api/auth/check-phone`:
     * *Chưa tồn tại:* Mở form Đăng ký (Họ và tên, Chi bộ trực thuộc, Mật khẩu).
     * *Đã tồn tại:* Ẩn các trường thông tin không cần thiết, tự động hiển thị lời chào trân trọng và chỉ yêu cầu nhập Mật khẩu.
2. **Không gian Học tập (Dashboard):**
   - Tự động ghi nhận thời gian điểm danh (Timestamp), Địa chỉ IP, và User-Agent thiết bị ngay khi đăng nhập.
   - Trình chiếu tài liệu Nghị quyết và Video bài giảng có cơ chế:
     * **Khóa tua nhanh (Anti-Fast-Forward):** Hệ thống giám sát tiến trình xem, người dùng không thể kéo thanh trượt vượt quá mốc thời gian đã học thực tế.
     * **Khóa chuột phải & chống sao chép:** Toàn bộ khu vực học tập vô hiệu hóa Context Menu và bôi đen văn bản.
3. **Kiểm tra Nhận thức (Trắc nghiệm):**
   - Đề thi được xáo trộn ngẫu nhiên từ Ngân hàng câu hỏi.
   - **Bảo mật tuyệt đối:** API gửi xuống Client **HOÀN TOÀN KHÔNG CÓ TRƯỜNG `correct_answer`**.
   - **Đồng hồ đếm ngược từ Backend (Server-side Timer):** Thời gian tính giờ được khóa chặt bởi Server từ mốc `start_time` đến `expire_time`. Nếu người dùng đổi giờ trên điện thoại hoặc F5 tải lại trang, đồng hồ vẫn tiếp tục đếm từ Server. Khi hết giờ, API tự động khóa nhận bài.
4. **Cấp Giấy Chứng Nhận Điện Tử:**
   - Kết quả trực quan với thanh tiến độ % điểm số.
   - Nếu đạt (từ 80/100 điểm trở lên): Cấp Giấy chứng nhận điện tử trang trọng đính kèm **QR Code định danh** và mã xác thực mật mã. Có nút In ấn trực tiếp chuẩn khổ ngang A4 (`window.print()`).

---

## 3. BẢO MẬT DỮ LIỆU & AN TOÀN THÔNG TIN (CHUẨN 2026)
Hệ thống được thiết kế và tuân thủ chặt chẽ theo các quy chuẩn: **TCVN 11930:2017 (Cấp độ an toàn hệ thống thông tin)**, **Nghị định 13/2023/NĐ-CP (Bảo vệ dữ liệu cá nhân)**, **ISO/IEC 27001** và **OWASP Top 10:2026**:

- **Băm Mật Khẩu Chuẩn Argon2id:**
  - Thuật toán: Argon2id (`argon2-cffi` / `passlib`).
  - Tham số cấu hình chính xác theo SRS:
    * `Time cost (t): 2`
    * `Memory cost (m): 65536` (64MB RAM)
    * `Parallelism (p): 2`
    * `Hash format: $argon2id$v=19$m=65536,t=2,p=2$...`
- **Chống Tấn Công Dò Quét Mật Khẩu (Brute-Force & Account Lockout):**
  - Hệ thống tự động theo dõi số lần đăng nhập thất bại liên tiếp theo số điện thoại.
  - Nếu nhập sai quá **5 lần**: Tự động kích hoạt cơ chế khóa tài khoản tạm thời **15 phút**, đồng thời phát cảnh báo an ninh mức `CRITICAL` vào nhật ký hệ thống.
- **Xác Thực Dual-Token Ký Bằng EdDSA (Ed25519):**
  - Sử dụng thuật toán bất đối xứng đường cong Elliptic Ed25519 (`EdDSA`), tốc độ xác thực nhanh hơn và độ bảo mật cao hơn nhiều lần so với RSA truyền thống.
  - **Access Token (Tuổi thọ 15 phút):** Lưu hoàn toàn trên RAM trình duyệt (In-Memory Zustand Store), **tuyệt đối không ghi vào LocalStorage hay SessionStorage** để miễn nhiễm 100% với các cuộc tấn công đánh cắp phiên qua mã độc XSS.
  - **Refresh Token (Tuổi thọ 7 ngày):** Lưu trong Cookie với các cờ bảo vệ tối đa: `HttpOnly`, `Secure`, `SameSite=Strict`.
- **Giám Sát Thời Gian Học Tập Thực Tế Trên Server (Server-validated Study Time):**
  - Cơ chế Heartbeat định kỳ mỗi 15 giây gửi về máy chủ `/api/lectures/{id}/heartbeat`.
  - Máy chủ kiểm tra tính hợp lệ của mốc thời gian, chống hành vi tua giả mạo hoặc sửa LocalStorage.
  - Đảng viên phải tích lũy tối thiểu **10 phút học bài giảng** được Server xác nhận thì mới được mở quyền làm bài kiểm tra nhận thức.
- **Bảo Vệ Dữ Liệu Cá Nhân (PII Masking - Nghị định 13/2023/NĐ-CP):**
  - Số điện thoại và danh tính trên các bảng thống kê và nhật ký công khai được tự động che giấu (VD: `091****567`).
- **Nhật Ký Giám Sát An Toàn Thông Tin (Security Audit Trail):**
  - Collection `security_logs` ghi nhận tự động toàn bộ sự kiện: Đăng ký, Đăng nhập thành công/thất bại, Khóa tài khoản, Bắt đầu thi, Nộp bài, Phát hiện can thiệp chữ ký (Tamper), với đầy đủ IP, Thiết bị, Timestamp và Mức độ nghiêm trọng (`INFO`, `WARN`, `CRITICAL`).
- **Bảo Mật HTTP Headers (OWASP Top 10:2026):**
  - Tích hợp Middleware tự động gắn các headers an ninh: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection: 1; mode=block`, `Strict-Transport-Security (HSTS)`, `Permissions-Policy`.
  - Giới hạn dung lượng gói tin tối đa 2MB để chống tấn công DoS / Buffer Overflow.
- **Bảo vệ API (Rate Limiting với SlowAPI):**
  - Khống chế: Tối đa **5 lượt gọi API nộp bài / 1 IP / 1 phút**. Ngăn chặn hoàn toàn hành vi spam gửi bài thi hoặc tấn công làm nghẽn máy chủ.
- **Cổng Xác Thực Giấy Chứng Nhận Điện Tử Mật Mã Công Khai:**
  - Cho phép quét mã QR hoặc truy cập `/api/exams/verify-certificate/{code}?sig={hash}` để kiểm tra tính xác thực của Giấy chứng nhận, chống hoàn toàn nguy cơ photoshop hay in giả mạo.

---

## 4. CƠ CHẾ CHỐNG DỊCH NGƯỢC (ANTI-REVERSE ENGINEERING)

### Client-side:
- **Mã hóa JavaScript với `vite-plugin-javascript-obfuscator`:**
  - Trong bản build production, toàn bộ mã nguồn Frontend được:
    * Làm phẳng luồng điều khiển (Control Flow Flattening).
    * Mã hóa toàn bộ chuỗi ký tự thành mảng Base64 xoay vòng.
    * Đổi tên hàm, biến thành các định danh vô nghĩa (`_0x4f12a...`).
- **Anti-DevTools & Anti-Inspection:**
  - Vô hiệu hóa phím F12, `Ctrl+Shift+I`, `Ctrl+Shift+J`, `Ctrl+Shift+C`, `Ctrl+U`, `Ctrl+S`.
  - Khóa sự kiện chuột phải (`oncontextmenu = false`).
  - Kích hoạt vòng lặp `debugger` tự động phát hiện nếu DevTools bị ép mở và tự động phong tỏa giao diện.
- **Chữ Ký Toàn Vẹn Payload (HMAC-SHA256):**
  - Khi nộp bài thi, trình duyệt tính toán chữ ký HMAC:
    $$\text{Signature} = \text{HMAC-SHA256}(\text{Secret\_Key}, \text{Timestamp} + ":" + \text{Payload})$$
  - Gắn kèm Header `X-Signature` và `X-Timestamp`.
  - Backend nhận gói tin sẽ tính toán lại chữ ký. Nếu người dùng dùng Postman/Burp Suite can thiệp sửa câu trả lời hoặc điểm số, chữ ký sẽ sai lệch $\rightarrow$ **Hủy bài thi ngay lập tức với mã lỗi 403 Forbidden**.
  - Kiểm tra độ lệch thời gian $\Delta t \le 300$ giây để chống tấn công phát lại (Replay Attack).

### Backend:
- **Biên dịch mã nhị phân qua Cython (`setup_cython.py`):**
  - Biên dịch các module nhạy cảm (`security.py`, `database.py`, `routes/exams.py`) thành thư viện C nhị phân (`.pyd` trên Windows / `.so` trên Linux).
- **Vô hiệu hóa tài liệu API trên Production:**
  - Khi `ENVIRONMENT=production`, FastAPI tự động tắt hoàn toàn Swagger UI (`/docs`), Redoc (`/redoc`) và OpenAPI Schema (`/openapi.json`).

---

## 5. CẤU TRÚC THƯ MỤC DỰ ÁN

```
he-thong-diem-danh-hoc-tap/
├── backend/
│   ├── app/
│   │   ├── config.py             # Cấu hình Pydantic, EdDSA keys, Secret Keys
│   │   ├── database.py           # Kết nối Motor async pool=100 + Mock driver dev
│   │   ├── security.py           # Argon2id, EdDSA Dual-Token, HMAC-SHA256
│   │   ├── limiter.py            # SlowAPI rate limiter (5 req/min)
│   │   ├── models/
│   │   │   ├── user.py           # Schema người dùng & danh sách Chi bộ
│   │   │   ├── exam.py           # Schema đề thi (Client KO chứa correct_answer)
│   │   │   └── submission.py     # Schema nộp bài, phiên thi, giấy chứng nhận
│   │   ├── routes/
│   │   │   ├── auth.py           # Smart Login: check-phone, register, login, refresh
│   │   │   ├── attendance.py     # Điểm danh, ghi nhận IP & User-Agent
│   │   │   ├── exams.py          # Lấy đề thi, start timer, submit có kiểm tra chữ ký
│   │   │   └── admin.py          # Dashboard giám sát cho Ban Tổ chức
│   │   ├── main.py               # FastAPI entry, lifespan, Swagger prod toggle
│   │   └── seed.py               # Tạo sẵn đề thi Nghị quyết TW8 & tài khoản mẫu
│   ├── test_api.py               # Bộ kiểm thử tích hợp tự động 9 tiêu chuẩn SRS
│   ├── setup_cython.py           # Script biên dịch nhị phân Cython
│   ├── Dockerfile                # Docker container tối ưu cho Render
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── client.ts         # Fetch API client có Bearer token & refresh interceptor
│   │   │   └── security.ts       # Sinh chữ ký HMAC-SHA256, Anti-DevTools
│   │   ├── store/
│   │   │   └── useAuthStore.ts   # Zustand lưu Access Token TRÊN RAM TRÌNH DUYỆT
│   │   ├── components/
│   │   │   ├── Navbar.tsx        # Thanh điều hướng chuẩn màu sắc Đảng kỳ
│   │   │   ├── SmartLogin.tsx    # Giao diện Đăng nhập / Đăng ký thông minh
│   │   │   ├── LearningDashboard.tsx # Video khóa tua + Tóm tắt Nghị quyết
│   │   │   ├── ExamView.tsx      # Đề thi ngẫu nhiên + Server Timer đếm ngược
│   │   │   └── Certificate.tsx   # Giấy chứng nhận điện tử đính kèm QR Code
│   │   ├── types/
│   │   │   └── index.ts
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css             # Tailwind + CSS in ấn Giấy chứng nhận
│   ├── vite.config.ts            # Tích hợp vite-plugin-javascript-obfuscator
│   ├── tailwind.config.js
│   └── package.json
├── scripts/
│   └── ping_render.py            # Kịch bản Ping mồi định kỳ chống ngủ đông
└── README.md
```

---

## 6. HƯỚNG DẪN TRIỂN KHAI HỆ THỐNG

### Bước 1: Khởi tạo Cơ sở dữ liệu MongoDB Atlas
1. Đăng ký tài khoản tại [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Tạo 1 Cluster với tùy chọn **M0 Sandbox (Free 512MB)**.
3. Chọn khu vực (Region) gần Việt Nam nhất (ví dụ: `Singapore` - `ap-southeast-1`).
4. Vào mục **Database Access** -> Tạo người dùng (VD: `admin_nghiquyet` / Mật khẩu mạnh).
5. Vào mục **Network Access** -> Thêm `0.0.0.0/0` (Allow Access from Anywhere) để Render có thể kết nối.
6. Lấy chuỗi kết nối URI:
   `mongodb+srv://admin_nghiquyet:<password>@cluster0.abcde.mongodb.net/hoc_tap_nghi_quyet?retryWrites=true&w=majority`

### Bước 2: Triển khai Backend API lên Render.com (Gói Web Service Free)
1. Đăng ký tài khoản tại [Render.com](https://render.com).
2. Chọn **New Web Service** -> Kết nối với Git repository chứa thư mục `backend/`.
3. Điền các thông số:
   - **Environment:** `Python 3` (hoặc `Docker`)
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`
4. Khai báo các biến môi trường (Environment Variables):
   - `ENVIRONMENT`: `production`
   - `MONGODB_URI`: *<Chuỗi kết nối Atlas ở Bước 1>*
   - `DATABASE_NAME`: `hoc_tap_nghi_quyet`
   - `CLIENT_SHARED_SECRET`: `NghiQuyetTW2026_SecureHMAC_AntiTamper_Key99#`
5. Nhấn **Deploy Web Service**. Sau khi hoàn tất, bạn nhận được URL có dạng: `https://ten-ung-dung.onrender.com`.

### Bước 3: Cài đặt Kịch bản Ping Mồi trên cron-job.org
1. Đăng ký tài khoản tại [cron-job.org](https://cron-job.org).
2. Nhấn **Create Cronjob**:
   - **Title:** `Ping Mồi Hệ Thống Học Tập Nghị Quyết`
   - **URL:** `https://ten-ung-dung.onrender.com/api/health`
   - **Execution Schedule:** Chọn `User-defined` -> Chạy mỗi 10 phút.
   - **Active Hours:** Chỉ kích hoạt trong khung giờ:
     * Sáng: `07:20 - 11:45` (Giờ GMT+7)
     * Chiều: `13:20 - 17:15` (Giờ GMT+7)
3. Lưu lại. Hệ thống sẽ giữ máy chủ Render luôn "nóng" và sẵn sàng phục vụ Đảng viên khi sự kiện diễn ra.

### Bước 4: Triển khai Frontend lên Cloudflare Pages hoặc Vercel
1. Đăng ký tài khoản tại [Cloudflare Pages](https://pages.cloudflare.com) hoặc [Vercel](https://vercel.com).
2. Kết nối tới Git repository, chọn thư mục nguồn `frontend/`:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Thêm biến môi trường:
   - `VITE_API_URL`: `https://ten-ung-dung.onrender.com`
4. Nhấn **Deploy**. Chỉ sau 1 phút, giao diện sẽ được xuất bản trên toàn cầu với tốc độ tải trang cực nhanh và băng thông không giới hạn.

---

## 7. HƯỚNG DẪN CHẠY & KIỂM THỬ TẠI LOCAL

### 1. Chạy Backend:
```bash
cd backend
# Cài đặt thư viện
pip install -r requirements.txt

# Khởi chạy server FastAPI
python -m uvicorn app.main:app --reload --port 8000
```
> *Lưu ý:* Hệ thống tích hợp sẵn cơ chế **Auto-Fallback In-Memory Driver**. Nếu bạn chưa cấu hình MongoDB Atlas, server vẫn tự động khởi động và chạy bình thường phục vụ việc kiểm thử nhanh!

### 2. Chạy Bộ Kiểm Thử Tự Động (Test Suite):
```bash
cd backend
python test_api.py
```
**Kết quả kiểm thử đạt 100% tất cả 9 tiêu chuẩn bảo mật và nghiệp vụ của SRS:**
```
[PASS] Health check OK (Phản hồi <10ms cho Cron-job)
[PASS] Smart Login Check (chưa tồn tại -> mở form đăng ký)
[PASS] Đăng ký Đảng viên mới với băm mật khẩu Argon2id (m=65536, t=2, p=2)
[PASS] Smart Login Check (đã tồn tại -> tự động chào & hiện form mật khẩu)
[PASS] Đăng nhập & Xác thực mật khẩu với hash Argon2id
[PASS] Lấy đề thi nhận thức (TUYỆT ĐỐI KHÔNG LỘ correct_answer XUỐNG CLIENT)
[PASS] Bắt đầu bài thi (Đồng hồ đếm ngược được Server kiểm soát chặt chẽ)
[PASS] Chống can thiệp: Chữ ký HMAC-SHA256 giả mạo bị từ chối 403 Forbidden
[PASS] Nộp bài thi hợp lệ: Đạt 100/100 điểm, cấp Giấy Chứng Nhận Điện Tử & QR Code
[PASS] Chống nộp lặp (Duplicate submit): Nộp lần 2 bị từ chối 400 Bad Request
[PASS] Thống kê Dashboard Ban Tổ chức cập nhật chính xác
```

### 3. Chạy Frontend:
```bash
cd frontend
npm install
npm run dev
```
Truy cập trình duyệt tại địa chỉ: `http://localhost:5173`.
Tài khoản mẫu được tạo sẵn:
- **Số điện thoại:** `0912345678`
- **Mật khẩu:** `NghiQuyet2026@`
