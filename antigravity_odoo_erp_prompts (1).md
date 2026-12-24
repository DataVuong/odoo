# Bộ Prompt Hoàn Chỉnh Cho Google Antigravity: Thiết Kế & Xây Dựng Hệ Thống ERP Dạng Module (NestJS + Prisma + Next.js)

Tài liệu này là kịch bản prompt từ đầu đến cuối để bạn dùng trong **Google Antigravity** (App, IDE hoặc CLI) nhằm thiết kế, xây dựng, kiểm thử và đóng gói một hệ thống ERP dạng module tương tự hệ sinh thái 51 ứng dụng của Odoo trên nền **NestJS + Prisma + PostgreSQL + BullMQ + Jest + Next.js**.

## Cách dùng bộ prompt này trong Antigravity

1. **Khởi tạo thư mục dự án trống** và mở trong Antigravity.
2. **Tạo file `AGENTS.md`** ở thư mục gốc bằng nội dung ở **Giai đoạn 0** để Antigravity luôn tuân thủ kiến trúc chung ở mọi lượt làm việc.
3. **Chạy lần lượt từng giai đoạn** theo đúng thứ tự từ Giai đoạn 0 đến Giai đoạn 10. Với mỗi giai đoạn, duyệt kỹ **Implementation Plan** trước khi bấm tiếp tục.
4. **Đính kèm ảnh chụp màn hình từ Odoo**: Nếu bạn muốn giao diện khớp sát màn hình vừa trải nghiệm, nhấn `Ctrl + V` dán ảnh chụp view tương ứng (App Switcher, Kanban, Form, POS...) ngay vào cuối prompt của giai đoạn đó.
5. **Khóa chất lượng sau mỗi giai đoạn**: Sau khi sửa lỗi khó hoặc chỉnh lại UI chuẩn ý, chạy lệnh `/learn` để Antigravity tự lưu kinh nghiệm thành rule dùng chung cho các module sau.

| Giai đoạn | Phạm vi | Số module |
| :--- | :--- | :--- |
| Giai đoạn 0 | Thiết lập `AGENTS.md`, cấu trúc monorepo, Docker & CI | Nền tảng |
| Giai đoạn 1 | Core ERP Shell, Module Manager, UI Framework, Master Data | Nền tảng + Apps |
| Giai đoạn 2 | Cụm Bán hàng & Doanh thu (`crm`, `sales`, `pos`, `subscriptions`, `rental`) | 5 module |
| Giai đoạn 3 | Cụm Tài chính & Kế toán (`invoicing`, `accounting`, `expenses`, `documents`, `spreadsheet`, `sign`, `equity`, `esg`) | 8 module |
| Giai đoạn 4 | Cụm Tồn kho & Sản xuất (`inventory`, `purchase`, `manufacturing`, `shop_floor`, `plm`, `quality`, `maintenance`) | 7 module |
| Giai đoạn 5 | Cụm Trang web & Kênh số (`website`, `ecommerce`, `blog`, `forum`, `elearning`, `live_chat`) | 6 module |
| Giai đoạn 6 | Cụm Marketing (`email_marketing`, `sms_marketing`, `social_marketing`, `marketing_automation`, `events`, `surveys`) | 6 module |
| Giai đoạn 7 | Cụm Dịch vụ (`project`, `timesheet`, `helpdesk`, `planning`, `appointments`) | 5 module |
| Giai đoạn 8 | Cụm Nhân sự (`employees`, `recruitment`, `referrals`, `time_off`, `appraisals`, `payroll`, `fleet`) | 7 module |
| Giai đoạn 9 | Cụm Năng suất & Tùy chỉnh (`discuss`, `approvals`, `knowledge`, `iot`, `voip`, `ai`, `studio`) | 7 module |
| Giai đoạn 10 | Kiểm thử E2E liên thông, tối ưu hiệu năng & triển khai Production | Hoàn thiện |

## Giai đoạn 0: Khởi tạo Luật Dự Án (`AGENTS.md`) & Khung Repository

### File `AGENTS.md` (Tạo thủ công hoặc yêu cầu Antigravity tạo ở thư mục gốc)

```markdown
# Kiến trúc & Quy ước Hệ thống ERP Dạng Module (NestJS + Prisma + Next.js)

## 1. Tech Stack Chuẩn
- Backend: Node.js 20+, TypeScript, NestJS, Prisma ORM, PostgreSQL 16, Redis 7, BullMQ (`@nestjs/bullmq`), Zod / `class-validator`.
- Frontend: Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, TanStack Table, dnd-kit (Kanban).
- Monorepo & Shared Types: pnpm workspaces (`apps/backend`, `apps/frontend`, `packages/shared`).
- Realtime: `@nestjs/websockets` (Socket.IO + Redis Adapter) cho Thảo luận, Live Chat, POS Kitchen, IoT.
- Hạ tầng dev: Docker Compose (`postgres`, `redis`, `backend`, `worker`, `frontend`).

## 2. Kiến trúc Modular Monolith trên NestJS
- Mọi module nghiệp vụ nằm độc lập trong `apps/backend/src/modules/<module_key>/` (NestJS `@Module()`) và `apps/frontend/src/modules/<module_key>/`.
- Mỗi module BẮT BUỘC có file `manifest.json` gồm:
  `{ "key", "name", "category", "version", "icon", "summary", "depends": [], "routes": [], "permissions": [], "autoInstall": false }`.
- Giao tiếp liên module đi qua `@nestjs/event-emitter` (Domain Event Bus) hoặc Service được export công khai từ module khai báo trong `depends`; KHÔNG truy vấn chéo trực tiếp bảng nội bộ của module chưa khai báo trong `depends`.
- Schema Prisma tổ chức theo `prisma/schema/*.prisma` (bật `prismaSchemaFolder`) hoặc tách rõ từng khối model theo module; mọi bảng nghiệp vụ chính đều có: `id` (UUID), `companyId`, `createdAt`, `updatedAt`, `createdBy`, `updatedBy`, `isArchived`, và `customFields` (`Json` / JSONB để tương thích `studio`).

## 3. Chuẩn UI/UX Đồng Bộ Kiểu Odoo
- App Switcher (màn hình Home): Lưới icon ứng dụng đã cài đặt, có ô tìm kiếm nhanh ứng dụng.
- Top Navbar: Nút quay về App Switcher (9 chấm), tên module hiện tại, menu cấp 1/cấp 2 của module, góc phải gồm Thông báo Activities, Thảo luận, Chuyển công ty, Hồ sơ người dùng.
- Control Panel (chuẩn cho mọi màn hình danh sách): Nút "Mới" (bên trái), Breadcrumb, Thanh Search hỗ trợ Filter / Group By / Favorites, Nút chuyển chế độ xem (List / Kanban / Calendar / Pivot / Graph).
- Form View chuẩn:
  - Thanh đầu: Các nút hành động chính (Xác nhận, Gửi, In, Hủy...) bên trái; Statusbar tiến trình trạng thái bên phải.
  - Smart Buttons góc trên bên phải Form Sheet để nhảy nhanh sang các bản ghi liên kết (vd: số Hóa đơn, số Phiếu xuất kho, số Lệnh sản xuất).
  - Form Sheet ở giữa: Tiêu đề + các trường chính + Notebook Tabs bên dưới (Chi tiết dòng, Thông tin khác, Ghi chú).
  - Chatter Panel ở cột bên phải: Gửi tin nhắn, Ghi chú nội bộ, Lên lịch hoạt động (Activity), và Audit Log tự động khi các trường quan trọng thay đổi.

## 4. Quy tắc Chất Lượng & Kiểm Thử
- Tuyệt đối không dùng dữ liệu giả (mock data) cứng trong UI sau khi đã kết nối API.
- Không sửa các file migration Prisma cũ đã áp dụng; luôn tạo migration mới bằng `prisma migrate dev`.
- Mọi thao tác tài chính và tồn kho phải bọc trong `prisma.$transaction(...)` và đảm bảo idempotency.
- Mọi prompt thực thi chỉ được xem là hoàn thành sau khi chạy `jest` + `supertest` (backend), `npm run build` / `tsc --noEmit` (frontend) và kiểm tra luồng thực tế bằng `/browser`.
```

### Prompt 0.1 — Dựng bộ khung Monorepo & Docker Compose

```text
/plan /grill-me Khởi tạo khung monorepo cho hệ thống ERP dạng module tuân thủ hoàn toàn @AGENTS.md.

Yêu cầu:
1. Tạo cấu trúc pnpm workspace:
   - `apps/backend/` (NestJS + TypeScript, `src/core/`, `src/modules/`, `prisma/`, `test/`)
   - `apps/frontend/` (Next.js App Router + TypeScript + Tailwind + shadcn/ui, `src/core/`, `src/modules/`)
   - `packages/shared/` (chứa kiểu TypeScript, Zod schemas và hằng số dùng chung)
   - `docker-compose.yml` chạy PostgreSQL 16, Redis 7, Backend, BullMQ Worker (`worker.ts`), Frontend.
   - `Makefile` với các lệnh: `make up`, `make migrate`, `make seed`, `make test-be`, `make test-fe`.
2. Cấu hình lint/format chuẩn (`eslint`, `prettier`, `jest`, `supertest` cho backend; `eslint`, `tsc --noEmit` cho frontend).
3. Tạo healthcheck endpoint `GET /api/v1/health` dùng `PrismaService` kiểm tra kết nối PostgreSQL và `ioredis` kiểm tra Redis, cùng trang `/` trên frontend hiển thị trạng thái kết nối.

Ràng buộc:
- Chưa viết code nghiệp vụ ERP ở bước này.
- Mọi biến môi trường tách ra `.env.example`.

Tiêu chí hoàn thành:
- `jest` pass, `npm run build` pass, và `/browser` mở trang chủ xác nhận kết nối backend + database + Redis thành công.
```

## Giai đoạn 1: Nền tảng Lõi (Core ERP Shell, Module Engine & Master Data)

### Prompt 1.1 — Core Backend: Auth, Multi-Company, RBAC, Module Manager & Chatter Engine

```text
/plan Xây dựng tầng Core Backend trong `apps/backend/src/core/` tuân thủ @AGENTS.md.

Các thành phần bắt buộc:
1. Auth & Multi-Company:
   - Đăng nhập/đăng xuất (Passport JWT Access + Refresh Token), quản lý `User`, `Company`, cho phép 1 user thuộc nhiều công ty và chuyển công ty active qua header `X-Company-Id` (đọc qua NestJS AsyncLocalStorage / Request Context).
2. RBAC phân quyền chi tiết:
   - `Role`, `Permission` theo định dạng `<module>.<model>.<read|create|write|delete>` kèm `ModuleGuard` + `PermissionGuard` + Record Rules (lọc dữ liệu theo `companyId` hoặc quyền sở hữu bản ghi).
3. Module Registry (`apps/backend/src/core/module-manager/`):
   - Tự động quét tất cả `apps/backend/src/modules/*/manifest.json` và đồng bộ vào bảng `ir_modules`.
   - API `GET /api/v1/apps`, `POST /api/v1/apps/:key/install`, `POST /api/v1/apps/:key/uninstall`.
   - Khi cài module, tự kiểm tra và cài các module phụ thuộc trong `depends`; khi gỡ, chặn nếu còn module khác đang phụ thuộc.
   - `ModuleActiveGuard` chặn mọi request API vào module chưa ở trạng thái `installed`.
4. Sequence Generator (`ir_sequences`):
   - Tự sinh mã chứng từ theo mẫu cấu hình được (vd: `SO/{year}/{seq:04d}`, `INV/{year}/{seq:05d}`, `WH/OUT/{seq:05d}`) an toàn đồng thời bên trong `prisma.$transaction` (`SELECT ... FOR UPDATE`).
5. Domain Event Bus & BullMQ:
   - Cấu hình `EventEmitterModule.forRoot()` (`@nestjs/event-emitter`) cho sự kiện đồng bộ/nội bộ (vd: `sales.order.confirmed`, `inventory.picking.done`) và `BullModule.forRoot()` cho hàng đợi tác vụ nền.
6. Chatter & Activities Engine (đa hình theo `resModel` + `resId`):
   - Bảng `mail_messages` (comment, internal_note, system_tracking), `mail_activities` (to-do, call, email, meeting, hạn chót, người phụ trách), `ir_attachments`.
   - Service/Interceptor tự động ghi diff thay đổi các trường quan trọng được cấu hình tracking.

Tiêu chí hoàn thành:
- Chạy `prisma migrate dev` và script `prisma/seed.ts` tạo tài khoản `admin@erp.local` + công ty mẫu.
- Viết unit & e2e test bằng `jest` + `supertest` kiểm tra: đăng nhập, kiểm tra RBAC, cài/gỡ module có phụ thuộc, sinh sequence không trùng khi gọi song song, và ghi nhận Chatter log.
```

### Prompt 1.2 — Core Frontend: Odoo-like Shell & Generic View Framework

```text
/plan Xây dựng giao diện lõi và bộ Generic View Framework trong `apps/frontend/src/core/` theo chuẩn UI trong @AGENTS.md.

Các thành phần bắt buộc:
1. Layout & Navigation:
   - Trang `/login` và cơ chế bảo vệ route.
   - Trang `/apps` (App Switcher Grid): lưới icon ứng dụng đã cài đặt, hỗ trợ gõ phím để lọc nhanh ứng dụng.
   - Top Navbar động: nút App Switcher, tên & menu của module đang mở, biểu tượng Activities (đếm số việc quá hạn/hôm nay), bộ chuyển công ty, menu user.
   - Module `apps` (Cửa hàng Ứng dụng nội bộ): xem toàn bộ 51 module (kể cả module chưa cài), lọc theo 9 nhóm, nút Cài đặt / Gỡ cài đặt gọi API thật.
2. Bộ Generic View Components tái sử dụng cho mọi module:
   - `ControlPanel`: nút Tạo mới, Breadcrumb, SearchBar hỗ trợ thêm tag Filter, Group By và lưu Favorites, nút chuyển chế độ xem.
   - `DataListView`: bảng dữ liệu (`@tanstack/react-table`) hỗ trợ chọn nhiều dòng (bulk actions: xóa/lưu trữ/export CSV), sắp xếp, phân trang, nhóm dòng.
   - `KanbanBoardView`: kéo-thả thẻ giữa các cột bằng `@dnd-kit`, hiển thị tổng tiền/số lượng trên đầu cột, thêm nhanh thẻ.
   - `FormViewShell`: Header (Action Buttons + Statusbar), Smart Buttons bar, Form Sheet 2 cột + Notebook Tabs, và cột phải `ChatterPanel` (nhắn tin, ghi chú nội bộ, tạo Activity, xem lịch sử thay đổi, đính kèm file).
   - `CalendarView` và `PivotGraphView` (biểu đồ bar/line/pie + bảng tổng hợp nhóm theo chiều).

Tiêu chí hoàn thành:
- `npm run build` và `tsc --noEmit` không lỗi.
- Dùng `/browser` đăng nhập bằng tài khoản admin, kiểm tra App Switcher, vào module Apps, cài thử một module mẫu và xác nhận menu cập nhật ngay.
```

### Prompt 1.3 — Master Data Dùng Chung (`contacts`, `products`, `settings`)

```text
/plan Xây dựng 3 module NestJS nền tảng dùng chung cho toàn bộ hệ thống ERP: `contacts`, `products`, và `settings`.

Yêu cầu chi tiết:
1. Module `contacts` (Danh bạ / Đối tác):
   - Model Prisma `ResPartner`: hỗ trợ Công ty và Cá nhân (liên kết công ty cha), phân loại Khách hàng / Nhà cung cấp / Nhân viên, mã số thuế, nhiều địa chỉ (Hóa đơn, Giao hàng), danh bạ liên hệ, thẻ (tags).
   - Hỗ trợ List, Kanban, Form có Chatter và Smart Buttons (sẽ tự hiện số cơ hội, đơn bán, hóa đơn khi các module tương ứng được cài).
2. Module `products` (Sản phẩm & Dịch vụ):
   - Model Prisma `ProductTemplate`, `ProductVariant` (thuộc tính màu sắc/kích cỡ), `ProductCategory`, `Uom` (đơn vị tính và tỷ lệ quy đổi), `Pricelist` (bảng giá theo số lượng/thời gian).
   - Phân loại sản phẩm: Hàng lưu kho (Storable), Tiêu dùng (Consumable), Dịch vụ (Service).
   - Trường giá bán, giá vốn, thuế mặc định, mã vạch (barcode), mã nội bộ (SKU).
3. Module `settings` (Thiết lập chung):
   - Quản lý Công ty (logo, địa chỉ, tiền tệ mặc định), Người dùng & Phân quyền RBAC, Thuế suất (VAT 0%, 5%, 8%, 10%), Tiền tệ & Tỷ giá, và quản lý `ir_sequences`.

Tiêu chí hoàn thành:
- Seed 10 đối tác mẫu, 15 sản phẩm đủ 3 loại, thuế VAT Việt Nam và tiền tệ VND/USD.
- `jest` pass toàn bộ CRUD & phân quyền.
- `/browser` tạo 1 khách hàng mới, 1 sản phẩm có biến thể, kiểm tra tìm kiếm/lọc và log trong Chatter.
```

## Giai đoạn 2: Cụm Bán hàng & Doanh thu (5 Module)

### Prompt 2.1 — `crm` & `sales` (Từ Lead đến Đơn bán)

```text
/plan Xây dựng 2 module NestJS liên thông `crm` và `sales` (khai báo `depends: ["contacts", "products"]`).

1. Module `crm`:
   - Model Prisma: `CrmStage`, `CrmLead` (phân biệt Lead và Opportunity), `CrmTeam`, `CrmLostReason`.
   - Kanban Pipeline theo giai đoạn (Mới → Đủ điều kiện → Đề xuất → Thắng), kéo thả cập nhật stage + xác suất chốt + ghi Chatter.
   - Tính doanh thu kỳ vọng (`expectedRevenue * probability`), lọc theo nhân viên/đội ngũ, đánh dấu Thắng/Thua (chọn lý do thua).
   - Nút "Tạo báo giá mới" mở Form `sales` điền sẵn khách hàng, cơ hội liên kết và sản phẩm.
2. Module `sales`:
   - Model Prisma: `SaleOrder`, `SaleOrderLine`, `PaymentTerm`.
   - Statusbar: `draft` (Báo giá) → `sent` (Đã gửi) → `sale` (Đơn bán) → `done` (Đã khóa) / `cancel` (Đã hủy).
   - Tự tính thành tiền từng dòng, chiết khấu %, thuế VAT, tổng trước thuế và tổng thanh toán.
   - Nút "Xác nhận đơn bán": đổi trạng thái sang `sale`, phát sự kiện `sales.order.confirmed` qua `EventEmitter2`.
   - Cổng xem trước khách hàng (Customer Portal link) để xem báo giá, ký xác nhận online hoặc xuất PDF báo giá (Puppeteer / `pdf-lib`).
   - Smart Buttons: liên kết về Cơ hội CRM, Hóa đơn, Phiếu giao hàng (hiện khi module liên quan đã cài).

Tiêu chí hoàn thành:
- Integration test `jest` + `supertest`: Tạo Opportunity ở CRM → Kéo sang Đề xuất → Tạo Báo giá ở Sales → Xác nhận Đơn bán → kiểm tra sự kiện `sales.order.confirmed` được phát.
- `/browser` thao tác trọn luồng trên UI, kéo-thả Kanban và xuất thử bản xem trước báo giá.
```

### Prompt 2.2 — `pos` (Điểm bán hàng Cửa hàng & Nhà hàng)

```text
/plan Xây dựng module `pos` (`depends: ["sales", "products", "contacts"]`) hỗ trợ cả 2 chế độ: Cửa hàng bán lẻ (Shop) và Nhà hàng (Restaurant).

Yêu cầu chi tiết:
1. Cấu hình & Phiên bán hàng (`PosConfig`, `PosSession`, `PosPaymentMethod`):
   - Mở ca (nhập tiền mặt đầu ca) → Bán hàng → Đóng ca (đối chiếu tiền thực tế vs hệ thống, ghi nhận chênh lệch).
2. Giao diện bán hàng POS toàn màn hình tối ưu cảm ứng/phím tắt:
   - Danh mục sản phẩm + lưới sản phẩm + tìm nhanh bằng tên/SKU/mã vạch.
   - Giỏ hàng bên trái: chỉnh số lượng, chiết khấu, giá bằng bàn phím số ảo, chọn khách hàng, ghi chú món.
   - Màn hình Thanh toán: hỗ trợ chia nhiều phương thức (Tiền mặt, Chuyển khoản/QR, Thẻ), tự tính tiền thối, in hóa đơn nhiệt (print view).
   - Chế độ Nhà hàng: sơ đồ tầng & bàn (`PosFloor`, `PosTable`), chọn bàn, tách/gộp bàn, gửi lệnh món realtime qua WebSocket xuống màn hình bếp (Kitchen Display).
   - Hỗ trợ hàng đợi offline cơ bản bằng IndexedDB khi mất mạng và tự đồng bộ khi có mạng lại.
3. Phát sự kiện `pos.order.paid` khi thanh toán xong để trừ kho và ghi nhận doanh thu.

Tiêu chí hoàn thành:
- `jest` kiểm tra mở phiên, tạo đơn POS thanh toán 2 phương thức, đóng phiên tính đúng tổng quỹ.
- `/browser` mở phiên POS chế độ Nhà hàng, chọn bàn, gọi 3 món, thanh toán và đóng ca không lỗi console.
```

### Prompt 2.3 — `subscriptions` (Gói đăng ký) & `rental` (Cho thuê)

```text
/plan Xây dựng 2 module `subscriptions` và `rental` (`depends: ["sales", "products", "contacts"]`).

1. Module `subscriptions`:
   - Model Prisma: `SubscriptionPlan` (chu kỳ tháng/quý/năm, tự gia hạn, chu kỳ dùng thử), `Subscription`, `SubscriptionLine`.
   - Statusbar: Nháp → Đang hoạt động → Tạm dừng → Đã hủy / Hết hạn.
   - BullMQ Repeatable Job (`subscriptions-renewal`) tự động kiểm tra các gói đến hạn gia hạn, phát sự kiện tạo hóa đơn định kỳ và cập nhật ngày thanh toán kế tiếp.
   - Dashboard KPI: MRR (Doanh thu định kỳ hàng tháng), ARR, tỷ lệ rời bỏ (Churn rate), tỷ lệ gia hạn.
2. Module `rental`:
   - Model Prisma: `RentalOrder`, `RentalOrderLine` (thời gian bắt đầu/kết thúc thuê, đơn giá theo giờ/ngày/tuần, tiền đặt cọc).
   - Kiểm tra xung đột lịch khả dụng trong transaction (không cho thuê trùng thiết bị/số lượng trong cùng khung thời gian).
   - Luồng trạng thái: Báo giá → Đã xác nhận → Đã giao khách (Pickup) → Đã thu hồi (Return) kèm kiểm tra tình trạng và tự tính phí trả trễ nếu quá hạn.
   - Chế độ xem Lịch (Timeline/Calendar) hiển thị toàn bộ lịch thuê theo sản phẩm.

Tiêu chí hoàn thành:
- `jest` test kiểm tra xung đột lịch thuê, tính phí trả trễ, và chạy job BullMQ gia hạn gói đăng ký.
- `/browser` tạo 1 gói đăng ký xem KPI MRR, tạo 1 đơn cho thuê thực hiện đủ bước Giao và Thu hồi.
```

## Giai đoạn 3: Cụm Tài chính & Kế toán (8 Module)

### Prompt 3.1 — `invoicing` (Hóa đơn) & `accounting` (Kế toán bút toán kép)

```text
/plan Xây dựng cụm tài chính cốt lõi `invoicing` và `accounting` (`depends: ["contacts", "products", "sales"]`).

1. Module `invoicing`:
   - Model Prisma: `AccountMove` (loại: `out_invoice` Hóa đơn bán, `in_invoice` Hóa đơn mua, `out_refund`/`in_refund` Ghi có/Hoàn tiền, `entry` Bút toán tổng hợp), `AccountMoveLine`, `AccountPayment`.
   - Statusbar: Nháp (`draft`) → Đã đăng (`posted`) → Hủy (`cancel`), kèm trạng thái thanh toán (`not_paid`, `partial`, `paid`, `in_payment`).
   - Liên kết với `sales`, `pos`, `subscriptions`, `rental`: nút "Tạo hóa đơn" sinh hóa đơn nháp kế thừa đầy đủ dòng hàng & thuế, cập nhật Smart Button hai chiều.
   - Ghi nhận thanh toán (toàn phần hoặc nhiều đợt), tự cập nhật công nợ còn lại và cảnh báo hóa đơn quá hạn.
2. Module `accounting` (Kế toán kép Double-Entry):
   - Hệ thống tài khoản (`AccountAccount`: Tài sản, Nợ phải trả, Vốn chủ sở hữu, Doanh thu, Chi phí) seed sẵn khung cơ bản (hỗ trợ chuẩn Thông tư 200 hoặc quốc tế).
   - Sổ nhật ký (`AccountJournal`: Bán hàng, Mua hàng, Ngân hàng, Tiền mặt, Khác).
   - Bắt buộc cân bằng Nợ = Có (`sum(debit) == sum(credit)`) trên mọi bút toán trong `prisma.$transaction` khi `posted`; không cho sửa/xóa bút toán đã đăng (chỉ đảo bút toán).
   - Đối soát ngân hàng (`BankStatement`): import CSV sao kê ngân hàng và khớp tự động/thủ công với khoản thanh toán/hóa đơn.
   - Báo cáo tài chính động theo khoảng thời gian: Bảng cân đối số phát sinh (Trial Balance), Kết quả kinh doanh (P&L), Bảng cân đối kế toán (Balance Sheet), Sổ cái (General Ledger), Báo cáo tuổi nợ (Aged Receivable/Payable).

Tiêu chí hoàn thành:
- `jest` kiểm tra ràng buộc cân bằng Nợ = Có, thanh toán từng phần, khóa sửa bút toán đã đăng, và độ chính xác số liệu P&L / Balance Sheet.
- `/browser` đi trọn luồng: Xác nhận Đơn bán → Tạo Hóa đơn → Đăng hóa đơn → Ghi nhận thanh toán → Mở Báo cáo P&L xác nhận doanh thu tăng đúng số tiền.
```

### Prompt 3.2 — `expenses` (Chi phí), `documents` (Tài liệu) & `sign` (Ký tên điện tử)

```text
/plan Xây dựng 3 module tài chính - hành chính `expenses`, `documents`, `sign` (`depends: ["accounting", "contacts"]`).

1. Module `expenses`:
   - Nhân viên tạo phiếu chi phí (`HrExpense`) kèm ảnh chụp hóa đơn/chứng từ, phân loại danh mục chi phí, chọn hình thức (Nhân viên tự trả / Công ty trả).
   - Gom thành Bảng kê chi phí (`HrExpenseSheet`): Nháp → Đã nộp → Quản lý duyệt → Kế toán đăng bút toán (`accounting`) → Đã hoàn tiền.
2. Module `documents`:
   - Kho tài liệu tập trung theo cấu trúc Workspace / Thư mục / Thẻ (`DocumentFolder`, `DocumentFile`), xem trước PDF/ảnh trực tiếp, quản lý phiên bản file, chia sẻ link có thời hạn.
   - Hành động nhanh trên tài liệu: "Tạo Hóa đơn mua hàng nháp" hoặc "Tạo Phiếu chi phí" gắn trực tiếp file chứng từ vào bản ghi đích.
3. Module `sign`:
   - Upload file PDF làm mẫu (`SignTemplate`), kéo-thả đặt vị trí các trường (Chữ ký, Tên, Ngày, Văn bản, Checkbox) theo từng vai trò người ký.
   - Gửi yêu cầu ký (`SignRequest`) qua link ký bảo mật; người nhận vẽ/nhập chữ ký trực tuyến; backend NestJS dùng `pdf-lib` ghép chữ ký lên PDF, sinh mã hash SHA-256 kiểm chứng và lưu bản hoàn chỉnh vào `documents`.

Tiêu chí hoàn thành:
- `jest` test quy trình duyệt chi phí sinh bút toán kế toán đúng, và quy trình ký PDF tạo ra file đầu ra hợp lệ có hash.
- `/browser` nộp 1 chi phí & duyệt hoàn tiền, upload 1 PDF vào `documents`, tạo yêu cầu ký ở `sign` và hoàn tất ký thử.
```

### Prompt 3.3 — `spreadsheet` (Bảng tính live), `equity` (Vốn chủ sở hữu) & `esg`

```text
/plan Xây dựng 3 module phân tích & quản trị tài chính `spreadsheet`, `equity`, `esg` (`depends: ["accounting", "documents"]`).

1. Module `spreadsheet`:
   - Trình bảng tính trực tuyến trên web (tích hợp formula engine như `hyperformula`) hỗ trợ công thức cơ bản (`SUM`, `AVERAGE`, `IF`, `VLOOKUP`) và hàm tùy biến truy vấn trực tiếp dữ liệu ERP qua API (vd: `=ERP.ACCOUNT_BALANCE("511", "2026-01-01", "2026-12-31")`, `=ERP.SALES_TOTAL("2026")`).
   - Hỗ trợ lưu mẫu báo cáo quản trị, xuất `.xlsx` (ExcelJS) và nhúng bảng tính vào Dashboard.
2. Module `equity`:
   - Quản lý loại cổ phần (`ShareClass`: Phổ thông, Ưu đãi), danh sách cổ đông (`Shareholder`), sự kiện phát hành/chuyển nhượng/chia tách cổ phần (`EquityTransaction`), quyền chọn ESOP (`OptionGrant` + lịch vesting).
   - Bảng Cap Table tự động tính tỷ lệ sở hữu, pha loãng (Fully Diluted) và định giá theo vòng gọi vốn.
3. Module `esg`:
   - Ghi nhận dữ liệu phát thải carbon (Scope 1, 2, 3), tiêu thụ điện/nước/nhiên liệu (cho phép trích xuất dữ liệu từ hóa đơn `accounting`), chỉ số nhân sự/xã hội và quản trị.
   - Dashboard tổng hợp lượng phát thải CO2e theo kỳ và xuất báo cáo ESG.

Tiêu chí hoàn thành:
- `jest` test hàm công thức `=ERP.*` lấy đúng số liệu từ DB, tính tỷ lệ Cap Table tổng = 100%, và tính tổng phát thải CO2e.
- `/browser` mở 1 bảng tính kéo số liệu doanh thu thật, xem Cap Table và dashboard ESG.
```

## Giai đoạn 4: Cụm Tồn kho & Sản xuất (7 Module)

### Prompt 4.1 — `inventory` (Tồn kho) & `purchase` (Mua hàng)

```text
/plan Xây dựng 2 module chuỗi cung ứng cốt lõi `inventory` và `purchase` (`depends: ["products", "contacts", "sales", "accounting"]`).

1. Module `inventory`:
   - Hệ thống kho kép (Double-entry Inventory): `StockWarehouse`, `StockLocation` (Vị trí nội bộ, Vị trí Nhà cung cấp, Vị trí Khách hàng, Hao hụt), `StockPicking` (Phiếu Nhập `IN`, Xuất `OUT`, Chuyển nội bộ `INT`), `StockMove`, `StockQuant` (tồn thực tế theo vị trí), `StockLot` (Lô / Số seri & hạn sử dụng).
   - Tự động lắng nghe `@OnEvent('sales.order.confirmed')` và `@OnEvent('pos.order.paid')` để sinh phiếu xuất kho; trừ tồn kho trong `prisma.$transaction` khi xác nhận Hoàn tất phiếu xuất.
   - Kiểm kê định kỳ (Inventory Adjustment), Quy tắc tái đặt hàng (Reordering Rules: mức tồn tối thiểu/tối đa), và định giá tồn kho (FIFO / Bình quân gia quyền) đẩy bút toán sang `accounting`.
2. Module `purchase`:
   - Model Prisma: `PurchaseOrder`, `PurchaseOrderLine`, `VendorPricelist`, `PurchaseRequisition` (đấu thầu/thỏa thuận khung).
   - Statusbar: Yêu cầu báo giá (`rfq`) → Đã gửi → Đơn mua hàng (`purchase`) → Hoàn tất.
   - Khi xác nhận PO, tự sinh phiếu nhập kho ở `inventory`.
   - Đối chiếu 3 chiều (3-way matching): so khớp số lượng giữa PO, Phiếu nhập kho và Hóa đơn mua hàng (`in_invoice` trong `invoicing`).

Tiêu chí hoàn thành:
- `jest` test trọn luồng: Tạo PO → Nhập kho (tăng quant) → Xác nhận Đơn bán → Xuất kho (giảm quant) → Kiểm tra tồn cuối kỳ và 3-way matching.
- `/browser` thực hiện nhập kho theo số Lô, bán hàng kiểm tra phiếu xuất kho tự sinh và xem báo cáo tồn kho theo vị trí.
```

### Prompt 4.2 — `manufacturing` (Sản xuất) & `shop_floor` (Điều hành xưởng)

```text
/plan Xây dựng 2 module `manufacturing` và `shop_floor` (`depends: ["inventory", "products"]`).

1. Module `manufacturing`:
   - Định mức nguyên vật liệu (`MrpBom`, `MrpBomLine`, hỗ trợ BOM nhiều cấp và phụ phẩm).
   - Trạm làm việc (`MrpWorkcenter`: công suất, chi phí/giờ) và Quy trình công nghệ (`MrpRouting`).
   - Lệnh sản xuất (`MrpProduction`): Nháp → Đã xác nhận → Đang sản xuất → Hoàn tất.
   - Khi hoàn tất lệnh sản xuất: tự động tạo chuyển dịch kho tiêu thụ nguyên vật liệu (xuất từ kho nguyên liệu sang vị trí Sản xuất) và nhập thành phẩm vào kho thành phẩm trong cùng `prisma.$transaction`, tự tính giá thành đơn vị.
2. Module `shop_floor`:
   - Giao diện điều hành xưởng tối ưu màn hình cảm ứng/tablet theo từng Work Center.
   - Hiển thị thẻ công việc (Work Orders) cần làm, hướng dẫn thao tác từng bước (ảnh/tài liệu), nút Bắt đầu / Tạm dừng / Hoàn tất tự bấm giờ thực tế, nhập số lượng thành phẩm và phế phẩm (Scrap).

Tiêu chí hoàn thành:
- `jest` test tạo BOM → tạo MO → kiểm tra tiêu thụ đúng định mức nguyên liệu và nhập đúng số lượng thành phẩm vào `StockQuant`.
- `/browser` mở giao diện `shop_floor`, chạy 1 Work Order từ Bắt đầu đến Hoàn tất và kiểm tra tồn kho cập nhật.
```

### Prompt 4.3 — `plm` (Vòng đời sản phẩm), `quality` (Chất lượng) & `maintenance` (Bảo dưỡng)

```text
/plan Xây dựng 3 module bổ trợ sản xuất `plm`, `quality`, `maintenance` (`depends: ["manufacturing", "inventory"]`).

1. Module `plm`:
   - Yêu cầu thay đổi kỹ thuật (`MrpEco` - Engineering Change Orders) dạng Kanban (Mới → Đang duyệt → Đã duyệt → Áp dụng).
   - Quản lý phiên bản BOM (v1, v2...), so sánh diff thành phần thay đổi trước khi áp dụng phiên bản BOM mới cho sản xuất.
2. Module `quality`:
   - Điểm kiểm soát chất lượng (`QualityPoint`) gắn vào thao tác Nhập kho, Xuất kho hoặc công đoạn Sản xuất (loại kiểm tra: Đạt/Không đạt, Đo thông số trong khoảng min-max, Chụp ảnh).
   - Phiếu kiểm tra (`QualityCheck`) bắt buộc hoàn tất trước khi đóng phiếu kho/công đoạn; Cảnh báo chất lượng (`QualityAlert`) dạng Kanban để xử lý lỗi và nguyên nhân gốc.
3. Module `maintenance`:
   - Danh mục thiết bị/máy móc (`MaintenanceEquipment` gắn với Work Center), Yêu cầu bảo dưỡng (`MaintenanceRequest`: Bảo dưỡng định kỳ phòng ngừa & Sửa chữa đột xuất).
   - Lịch bảo dưỡng dạng Calendar, thống kê MTBF (thời gian trung bình giữa các lần hỏng) và MTTR (thời gian sửa chữa trung bình).

Tiêu chí hoàn thành:
- `jest` test áp dụng ECO nâng phiên bản BOM, chặn hoàn tất nhập kho nếu chưa qua Quality Check, và tạo lịch bảo dưỡng định kỳ.
- `/browser` chạy thử 1 ECO, thực hiện 1 Quality Check không đạt sinh Quality Alert, và kéo thả 1 phiếu bảo dưỡng.
```

## Giai đoạn 5: Cụm Trang web & Kênh số (6 Module)

### Prompt 5.1 — `website` (Trình tạo web) & `ecommerce` (Thương mại điện tử)

```text
/plan Xây dựng 2 module hướng ra khách hàng `website` và `ecommerce` (`depends: ["products", "sales", "inventory", "invoicing"]`).

1. Module `website`:
   - Trình tạo trang kéo-thả dạng Block/Section Builder (Hero Banner, Feature Grid, Pricing, Testimonial, Contact Form, FAQ, Footer) lưu cấu trúc JSON vào `WebsitePage`.
   - Quản lý menu điều hướng, đa ngôn ngữ (VI/EN), metadata SEO (title, description, OpenGraph, sitemap.xml), chế độ Nháp / Xuất bản.
   - Form liên hệ trên web tự đẩy dữ liệu về `crm` (tạo Lead mới).
2. Module `ecommerce`:
   - Trang cửa hàng công khai `/shop`: danh mục, lọc theo thuộc tính biến thể & khoảng giá, tìm kiếm, hiển thị tình trạng còn hàng thời gian thực từ `inventory`.
   - Trang chi tiết sản phẩm, Giỏ hàng, Mã giảm giá/Khuyến mãi, Quy trình Checkout (địa chỉ giao hàng, phương thức vận chuyển, cổng thanh toán giả lập/webhook VNPay-Stripe sandbox).
   - Hoàn tất checkout tự tạo Đơn bán (`sales`), sinh Phiếu xuất kho (`inventory`) và Hóa đơn (`invoicing`), kèm trang Tài khoản khách hàng xem lịch sử đơn hàng.

Tiêu chí hoàn thành:
- `jest` test checkout giỏ hàng tạo đúng `SaleOrder`, `StockPicking` và `AccountMove`.
- `/browser` tạo 1 trang landing page mới bằng block builder, xuất bản, sau đó vào `/shop` mua 2 sản phẩm và kiểm tra đơn hàng xuất hiện trong backend `sales`.
```

### Prompt 5.2 — `blog`, `forum`, `elearning` & `live_chat`

```text
/plan Xây dựng 4 module tương tác cộng đồng & học tập `blog`, `forum`, `elearning`, `live_chat` (`depends: ["website", "crm"]`).

1. Module `blog`:
   - Quản lý chuyên mục, bài viết (trình soạn thảo Rich Text/Markdown), tác giả, thẻ, bình luận, lịch hẹn giờ xuất bản (BullMQ delayed job) và tối ưu SEO.
2. Module `forum`:
   - Hệ thống hỏi đáp Q&A và FAQ: đặt câu hỏi, trả lời, bình chọn (upvote/downvote), đánh dấu câu trả lời đúng, gắn thẻ, hệ thống điểm uy tín (Karma) mở khóa quyền kiểm duyệt.
3. Module `elearning`:
   - Khóa học (`SlideChannel`), chương và bài học (`SlideSlide`: Video, Tài liệu PDF, Bài viết, Quiz trắc nghiệm).
   - Theo dõi tiến độ học của học viên (% hoàn thành), chấm điểm bài kiểm tra và tự động xuất chứng chỉ PDF (`pdf-lib`) khi đạt điểm chuẩn.
4. Module `live_chat`:
   - Kênh chat trực tiếp (`ImLivechatChannel`) kèm đoạn mã widget nhúng sẵn lên `website`.
   - Khách truy cập nhắn tin realtime qua Socket.IO (`@nestjs/websockets`), hệ thống phân phối phiên chat đến nhân viên đang online; hỗ trợ chuyển nhanh hội thoại thành Lead (`crm`) hoặc Ticket (nếu đã cài `helpdesk`).

Tiêu chí hoàn thành:
- `jest` test chấm điểm quiz & cấp chứng chỉ eLearning, vote câu trả lời tăng Karma, và định tuyến phiên Live Chat.
- `/browser` đăng 1 bài blog, đặt & duyệt 1 câu hỏi trên forum, học xong 1 khóa mini nhận chứng chỉ, và chat thử trên widget live chat.
```

## Giai đoạn 6: Cụm Marketing (6 Module)

### Prompt 6.1 — `email_marketing`, `sms_marketing` & `social_marketing`

```text
/plan Xây dựng 3 module chiến dịch đa kênh `email_marketing`, `sms_marketing`, `social_marketing` (`depends: ["contacts", "crm", "website"]`).

1. Module `email_marketing`:
   - Quản lý danh sách gửi thư (`MailingList`), bộ lọc phân khúc động trên `ResPartner` / `CrmLead`.
   - Trình soạn email kéo-thả/template HTML, biến cá nhân hóa (`{{name}}`, `{{company}}`), A/B Testing tiêu đề, gửi nền qua BullMQ Worker (dùng Nodemailer + Mailpit dev).
   - Tracking pixel đo tỷ lệ Mở (Open), rút gọn/redirect link đo tỷ lệ Nhấp (Click), hủy đăng ký (Unsubscribe) và thống kê doanh thu quy đổi (UTM).
2. Module `sms_marketing`:
   - Soạn chiến dịch SMS có đếm ký tự/số đoạn tin, rút gọn link đo click, gửi hàng loạt qua BullMQ + gateway adapter (kèm mock provider để test local), báo cáo tỷ lệ gửi thành công/thất bại.
3. Module `social_marketing`:
   - Bảng điều khiển quản lý nhiều luồng tài khoản MXH (Facebook, LinkedIn, X, Instagram adapter), lên lịch đăng bài hàng loạt trên Calendar (BullMQ delayed job), theo dõi lượt tương tác và khách truy cập website theo thời gian thực để chủ động mời chat.

Tiêu chí hoàn thành:
- `jest` test gửi chiến dịch email qua BullMQ, ghi nhận sự kiện open/click/unsubscribe, và lên lịch bài đăng MXH.
- `/browser` tạo 1 chiến dịch email gửi thử, mở link tracking xác nhận biểu đồ tỷ lệ mở/nhấp cập nhật.
```

### Prompt 6.2 — `marketing_automation`, `events` & `surveys`

```text
/plan Xây dựng 3 module `marketing_automation`, `events`, `surveys` (`depends: ["email_marketing", "sms_marketing", "website", "ecommerce"]`).

1. Module `marketing_automation`:
   - Trình vẽ kịch bản tự động dạng cây/node (React Flow): định nghĩa đối tượng đầu vào (vd: Lead mới hoặc Khách vừa mua hàng), đặt độ trễ (sau 1 giờ / 3 ngày), hành động (Gửi Email, Gửi SMS, Cập nhật trường, Tạo Activity) và rẽ nhánh điều kiện (Đã mở email / Đã click / Không phản hồi).
   - BullMQ Worker chạy định kỳ thực thi bước tiếp theo cho từng bản ghi tham gia chiến dịch và lưu nhật ký thực thi.
2. Module `events`:
   - Quản lý sự kiện (online/offline), các hạng vé (`EventTicket`), giới hạn chỗ ngồi, trang đăng ký công khai trên `website`, bán vé nối qua `ecommerce`.
   - Sinh mã QR vé điện tử cho người tham dự và màn hình Check-in quét QR tại sự kiện.
3. Module `surveys`:
   - Trình tạo khảo sát/bài kiểm tra (trắc nghiệm 1/nhiều đáp án, thang điểm, tự luận, ma trận), rẽ nhánh câu hỏi theo điều kiện, chấm điểm tự động, giới hạn thời gian và trang báo cáo biểu đồ tổng hợp kết quả.

Tiêu chí hoàn thành:
- `jest` test thực thi kịch bản automation rẽ nhánh đúng điều kiện, đặt vé sự kiện kiểm tra giới hạn chỗ & check-in QR, và chấm điểm khảo sát.
- `/browser` vẽ 1 luồng automation 3 bước, đăng ký & check-in 1 vé sự kiện, và điền thử 1 khảo sát xem biểu đồ kết quả.
```

## Giai đoạn 7: Cụm Dịch vụ (5 Module)

### Prompt 7.1 — `project` (Dự án) & `timesheet` (Bảng chấm công nhiệm vụ)

```text
/plan Xây dựng 2 module quản lý dự án & chấm công `project` và `timesheet` (`depends: ["contacts", "sales", "invoicing"]`).

1. Module `project`:
   - Model Prisma: `ProjectProject`, `ProjectStage`, `ProjectTask` (hỗ trợ subtask, milestone, mức ưu tiên, người phụ trách, deadline, phụ thuộc giữa các task).
   - Đầy đủ chế độ xem: Kanban, List, Calendar, Gantt/Timeline và Báo cáo phân tích tiến độ.
   - Tự động lắng nghe `@OnEvent('sales.order.confirmed')`: nếu sản phẩm dịch vụ cấu hình tạo dự án/nhiệm vụ, tự sinh Project hoặc Task liên kết ngược về Đơn bán.
2. Module `timesheet`:
   - Ghi nhận giờ làm (`AccountAnalyticLine`) trực tiếp trong tab Bảng chấm công của Task hoặc qua màn hình Bảng lưới tuần (Weekly Timesheet Grid) + bộ bấm giờ Start/Stop timer.
   - So sánh giờ dự kiến vs giờ thực tế, phân biệt giờ có thể tính phí (Billable) và nội bộ; cho phép xuất hóa đơn tự động sang `invoicing` dựa trên tổng giờ đã chấm công.

Tiêu chí hoàn thành:
- `jest` test chốt Đơn bán dịch vụ tự sinh Task, chấm công giờ làm và xuất hóa đơn đúng số giờ × đơn giá.
- `/browser` tạo 1 dự án, kéo-thả task, chấm công trên lưới tuần và xuất hóa đơn thử.
```

### Prompt 7.2 — `helpdesk` (Hỗ trợ), `planning` (Kế hoạch) & `appointments` (Lịch hẹn)

```text
/plan Xây dựng 3 module dịch vụ khách hàng & điều phối `helpdesk`, `planning`, `appointments` (`depends: ["contacts", "project", "website"]`).

1. Module `helpdesk`:
   - Đội ngũ hỗ trợ (`HelpdeskTeam`), Ticket (`HelpdeskTicket`) dạng Kanban, quy tắc phân công tự động (round-robin / cân bằng tải).
   - Chính sách SLA (`HelpdeskSla`) tự tính hạn phản hồi & hạn xử lý, cảnh báo ticket sắp quá hạn, đánh giá hài lòng khách hàng (CSAT) sau khi đóng ticket.
   - Form gửi ticket trên `website` và nút tạo ticket từ `live_chat`.
2. Module `planning`:
   - Lập lịch ca làm việc (`PlanningSlot`) dạng lưới Timeline theo Nhân viên hoặc Vai trò; phát hiện trùng lịch, ca trống (Open Shifts) để nhân viên tự nhận, xuất bản lịch và gửi thông báo.
3. Module `appointments`:
   - Cấu hình loại lịch hẹn (`AppointmentType`: thời lượng, khung giờ khả dụng, thời gian đệm, nhân viên phụ trách).
   - Trang đặt lịch công khai trên `website`: khách chọn ngày/giờ trống (tự loại trừ lịch bận), điền thông tin, hệ thống tự tạo sự kiện lịch và gửi xác nhận.

Tiêu chí hoàn thành:
- `jest` test tính hạn SLA, kiểm tra xung đột ca trong `planning`, và chặn đặt trùng khung giờ trong `appointments`.
- `/browser` gửi 1 ticket từ web portal & xử lý qua các stage, xếp 1 ca trên `planning`, và đặt thử 1 lịch hẹn công khai.
```

## Giai đoạn 8: Cụm Nhân sự (7 Module)

### Prompt 8.1 — `employees` (Nhân viên), `recruitment` (Tuyển dụng) & `referrals` (Giới thiệu)

```text
/plan Xây dựng 3 module nhân sự cốt lõi `employees`, `recruitment`, `referrals` (`depends: ["contacts", "website"]`).

1. Module `employees`:
   - Model Prisma: `HrEmployee`, `HrDepartment`, `HrJob`, `HrContract` (hợp đồng lao động: mức lương cơ bản, phụ cấp, ngày hiệu lực).
   - Sơ đồ tổ chức (Org Chart) dạng cây tương tác, quản lý thông tin cá nhân/công việc phân tách quyền bảo mật (chỉ HR thấy dữ liệu nhạy cảm).
2. Module `recruitment`:
   - Vị trí tuyển dụng công khai trên trang `/jobs` của `website`, ứng viên nộp CV trực tuyến.
   - Phễu ứng viên (`HrApplicant`) dạng Kanban (Hồ sơ mới → Phỏng vấn vòng 1 → Vòng 2 → Đề nghị → Nhận việc), chấm điểm đánh giá, lên lịch phỏng vấn.
   - Nút "Tạo hồ sơ nhân viên" chuyển trực tiếp ứng viên trúng tuyển sang `employees`.
3. Module `referrals`:
   - Cổng nội bộ cho nhân viên xem các vị trí đang tuyển, chia sẻ link giới thiệu có mã tracking riêng, tự tích điểm thưởng khi ứng viên đi qua từng vòng và quy đổi phần thưởng.

Tiêu chí hoàn thành:
- `jest` test luồng: Nộp CV qua link giới thiệu → Chuyển giai đoạn tuyển dụng → Cộng điểm `referrals` → Chuyển thành Nhân viên chính thức.
- `/browser` xem Org Chart, ứng tuyển thử 1 vị trí trên `/jobs`, duyệt ứng viên thành nhân viên.
```

### Prompt 8.2 — `time_off` (Ngày nghỉ), `appraisals` (Đánh giá), `payroll` (Bảng lương) & `fleet` (Đội xe)

```text
/plan Xây dựng 4 module vận hành nhân sự `time_off`, `appraisals`, `payroll`, `fleet` (`depends: ["employees", "accounting", "timesheet", "planning"]`).

1. Module `time_off`:
   - Loại ngày nghỉ (Phép năm, Nghỉ ốm, Không lương...), Phân bổ quỹ phép (`HrLeaveAllocation`), Đơn xin nghỉ (`HrLeave`) với luồng duyệt 1 hoặc 2 cấp (Quản lý trực tiếp → HR).
   - Lịch nghỉ phép tổng quan toàn phòng ban; tự động đánh dấu bận trên `planning` khi đơn nghỉ được duyệt.
2. Module `appraisals`:
   - Chu kỳ đánh giá định kỳ (`HrAppraisal`): tự đánh giá của nhân viên + đánh giá của quản lý + phản hồi 360 độ, thiết lập mục tiêu KPI cho kỳ tiếp theo.
3. Module `payroll`:
   - Cấu trúc lương (`HrPayrollStructure`) và Quy tắc lương có thể cấu hình công thức (`HrSalaryRule`: Lương cơ bản, Phụ cấp, Tăng ca lấy từ `timesheet`, Trừ nghỉ không lương lấy từ `time_off`, BHXH/BHYT/BHTN, Thuế TNCN).
   - Chạy bảng lương theo đợt (Batch Payslips qua BullMQ), xuất phiếu lương PDF cho từng nhân viên, và tự động hạch toán bút toán chi phí lương sang `accounting`.
4. Module `fleet`:
   - Quản lý danh sách phương tiện (`FleetVehicle`), tài xế, đồng hồ công-tơ-mét, hợp đồng thuê/bảo hiểm xe (cảnh báo sắp hết hạn), nhật ký chi phí nhiên liệu & bảo dưỡng.

Tiêu chí hoàn thành:
- `jest` test duyệt đơn nghỉ phép trừ đúng quỹ phép, chạy tính phiếu lương chính xác theo quy tắc và sinh bút toán kế toán cân bằng Nợ = Có.
- `/browser` tạo & duyệt 1 đơn nghỉ phép, chạy 1 đợt bảng lương xuất phiếu lương, và thêm 1 bản ghi chi phí xe trong `fleet`.
```

## Giai đoạn 9: Cụm Năng suất & Tùy chỉnh (7 Module)

### Prompt 9.1 — `discuss` (Thảo luận), `approvals` (Phê duyệt) & `knowledge` (Kiến thức)

```text
/plan Xây dựng 3 module cộng tác nội bộ `discuss`, `approvals`, `knowledge` (`depends: ["employees"]`).

1. Module `discuss`:
   - Hệ thống nhắn tin thời gian thực (NestJS WebSocket Gateway + Redis Pub/Sub Adapter): Kênh công khai, Kênh riêng tư, Tin nhắn trực tiếp (DM), Mention `@user`, phản ứng emoji, đính kèm file, tìm kiếm tin nhắn.
   - Đồng bộ Hộp thư đến (Inbox) hiển thị mọi thông báo mới từ Chatter của toàn bộ các module ERP.
2. Module `approvals`:
   - Cấu hình loại phê duyệt (`ApprovalCategory`: Đề xuất mua sắm, Công tác, Thanh toán, Cấp thiết bị...) kèm danh sách người duyệt bắt buộc/tùy chọn và số người duyệt tối thiểu.
   - Luồng yêu cầu phê duyệt (`ApprovalRequest`): Nháp → Đã gửi → Đã duyệt / Từ chối, tự động thông báo qua `discuss`.
3. Module `knowledge`:
   - Hệ thống Wiki nội bộ dạng cây bài viết phân cấp (Workspace / Chia sẻ / Riêng tư), trình soạn thảo block giống Notion (heading, bảng, checklist, code block, chèn link bản ghi ERP).
   - Nút truy cập nhanh bài viết hướng dẫn ngay từ thanh công cụ của mọi module khác (vd: gắn bài viết hướng dẫn xử lý vào `helpdesk`).

Tiêu chí hoàn thành:
- `jest` test gửi nhận tin nhắn WebSocket, quy tắc phê duyệt đủ số người mới đổi trạng thái Đã duyệt, và phân quyền xem bài viết `knowledge`.
- `/browser` chat realtime giữa 2 tab trình duyệt, duyệt 1 yêu cầu trên `approvals` và tạo 1 cây tài liệu trên `knowledge`.
```

### Prompt 9.2 — `iot` (Internet vạn vật), `voip` (Điện thoại) & `ai` (Trợ lý AI tích hợp)

```text
/plan Xây dựng 3 module công nghệ nâng cao `iot`, `voip`, `ai` (`depends: ["discuss", "knowledge", "crm", "pos"]`).

1. Module `iot`:
   - Quản lý IoT Box / Gateway (`IotBox`) và thiết bị kết nối (`IotDevice`: Máy in hóa đơn ESC/POS, Máy quét mã vạch, Cân điện tử, Máy ảnh QC).
   - Giao tiếp hai chiều qua WebSocket/MQTT, kèm trình giả lập thiết bị ảo (Virtual IoT Simulator) để test đọc cân/in phiếu trực tiếp trên môi trường phát triển.
2. Module `voip`:
   - Thanh tiện ích điện thoại nổi (Softphone widget) luôn truy cập được từ Top Navbar, hỗ trợ cấu hình SIP/WebRTC (kèm chế độ giả lập cuộc gọi dev).
   - Hàng đợi cuộc gọi từ Activities của `crm`, tự hiển thị hồ sơ khách hàng khi có cuộc gọi đến, và tự động ghi log thời lượng + ghi chú cuộc gọi vào Chatter.
3. Module `ai`:
   - Tầng AI Agent & RAG tích hợp xuyên suốt hệ thống (dùng adapter hỗ trợ `@google/genai` hoặc OpenAI-compatible SDK qua biến môi trường):
     - Lập chỉ mục vector (`pgvector` trên PostgreSQL qua `prisma.$queryRaw`) cho bài viết `knowledge` và mô tả sản phẩm.
     - Trợ lý ngữ cảnh trong Chatter: nút "Tóm tắt lịch sử", "Gợi ý phản hồi khách hàng", "Tạo mô tả sản phẩm".
     - Hỏi đáp dữ liệu tự nhiên (Text-to-Analytics an toàn chỉ đọc theo quyền RBAC của user hiện tại).

Tiêu chí hoàn thành:
- `jest` test giả lập sự kiện từ thiết bị IoT, ghi log cuộc gọi VoIP vào Chatter, và truy vấn RAG trên `knowledge` tuân thủ phân quyền.
- `/browser` test in thử qua Virtual IoT, thực hiện 1 cuộc gọi giả lập từ trang CRM, và dùng nút AI tóm tắt một luồng Chatter.
```

### Prompt 9.3 — `studio` (Tùy chỉnh Low-code không cần sửa code lõi)

```text
/plan Xây dựng module `studio` (`depends: ["settings"]`) cho phép quản trị viên tùy biến hệ thống ERP trực tiếp trên giao diện.

Yêu cầu chi tiết:
1. Custom Fields Engine:
   - Cho phép mở chế độ "Chỉnh sửa bằng Studio" trên bất kỳ Form View nào, kéo-thả thêm trường mới (Text, Number, Date, Selection, Checkbox, Many2one liên kết bảng khác).
   - Lưu metadata cấu hình vào bảng `ir_model_fields` và lưu giá trị vào cột `customFields` (JSONB) của bản ghi đích; tự động hiển thị trường mới trên Form View, List View và bộ lọc SearchBar.
2. View Customizer:
   - Cho phép ẩn/hiện trường, đổi nhãn hiển thị, sắp xếp lại thứ tự tab/cột (lưu override layout JSON theo từng view trong `ir_ui_views`) và có nút "Khôi phục mặc định".
3. Automated Actions (If-This-Then-That):
   - Giao diện tạo quy tắc tự động: chọn Model → Trigger (Khi tạo mới / Khi cập nhật trường X / Theo lịch qua BullMQ) → Điều kiện lọc → Hành động (Cập nhật trường, Gửi Email, Tạo Activity, Gọi Webhook).
4. Tạo Ứng dụng mới (App Builder):
   - Wizard tạo nhanh 1 ứng dụng CRUD tùy chỉnh mới xuất hiện ngay trên App Switcher với đầy đủ List/Kanban/Form/Chatter.

Tiêu chí hoàn thành:
- `jest` test tạo custom field lưu/đọc JSONB đúng kiểu dữ liệu và thực thi Automated Action khi cập nhật bản ghi.
- `/browser` bật Studio trên `crm`, thêm 1 trường "Nguồn giới thiệu", lưu 1 cơ hội mới với trường này, và tạo 1 ứng dụng tùy chỉnh mới hiện trên App Switcher.
```

## Giai đoạn 10: Kiểm thử Liên thông Toàn Hệ thống, Tối ưu & Triển khai Production

### Prompt 10.1 — Bộ Kiểm Thử E2E 5 Chuỗi Nghiệp Vụ Xuyên Suốt

```text
/plan Viết và chạy bộ kiểm thử End-to-End (Playwright + Jest/Supertest) xác minh toàn bộ liên kết giữa các module đã xây dựng.

5 kịch bản bắt buộc phải pass 100%:
1. Lead-to-Cash: Khách gửi form trên `website` → sinh Lead ở `crm` → chuyển Báo giá `sales` → Xác nhận Đơn bán → tự sinh Phiếu xuất `inventory` → hoàn tất giao hàng → tạo & thanh toán Hóa đơn `invoicing` → kiểm tra bút toán & báo cáo P&L ở `accounting`.
2. Procure-to-Pay: Tồn kho chạm mức tối thiểu ở `inventory` → sinh Đơn mua hàng `purchase` → kiểm tra QC `quality` & Nhập kho → tạo Hóa đơn mua `invoicing` (3-way matching) → thanh toán & đối soát `accounting`.
3. Plan-to-Produce: Tạo BOM ở `manufacturing` → chạy ECO nâng cấp BOM ở `plm` → mở Lệnh sản xuất → thao tác hoàn tất trên `shop_floor` → kiểm tra trừ nguyên liệu & cộng thành phẩm ở `inventory`.
4. Hire-to-Retire: Ứng viên nộp CV qua link `referrals` trên `website` → tuyển dụng ở `recruitment` → tạo hồ sơ `employees` → duyệt nghỉ phép `time_off` → chạy bảng lương `payroll` → kiểm tra bút toán lương ở `accounting`.
5. Service-to-Resolution: Khách nhắn `live_chat` → tạo Ticket `helpdesk` có SLA → tra cứu `knowledge` / gợi ý từ `ai` → tạo Task `project` & chấm công `timesheet` → xuất hóa đơn dịch vụ `invoicing`.

Tiêu chí hoàn thành:
- Toàn bộ test `jest` và Playwright E2E chạy xanh, không có lỗi 500, không có lỗi console/hydration ở frontend.
```

### Prompt 10.2 — Bảo mật, Tối ưu Hiệu năng & Đóng gói Production

```text
/plan Rà soát bảo mật, tối ưu hiệu năng và hoàn thiện bộ triển khai Production cho toàn hệ thống ERP NestJS.

Yêu cầu:
1. Bảo mật:
   - Kiểm tra toàn bộ Controller đảm bảo gắn AuthGuard, PermissionGuard và cô lập dữ liệu theo `companyId` (chống IDOR).
   - Rate limiting (`@nestjs/throttler`) trên các endpoint công khai (`/login`, `/shop`, `/live-chat`, `/appointments`), validate file upload (MIME type + dung lượng), cấu hình Helmet, CORS & Security Headers chuẩn.
2. Hiệu năng:
   - Bổ sung database index trong Prisma cho toàn bộ khóa ngoại, trường tìm kiếm, `companyId`, `state`, và GIN index cho `customFields` (JSONB).
   - Tối ưu truy vấn Prisma (`select`/`include` gọn, tránh N+1 query trên List/Kanban/Báo cáo kế toán); cache metadata `manifest`, quyền RBAC và tỷ giá vào Redis.
3. Triển khai Production:
   - Tạo `Dockerfile` multi-stage tối ưu dung lượng cho `apps/backend` (chạy `prisma migrate deploy`) & `apps/frontend`, `docker-compose.prod.yml` kèm reverse proxy (Nginx/Caddy hỗ trợ HTTPS), backup tự động PostgreSQL định kỳ, và file hướng dẫn vận hành `DEPLOYMENT.md`.

Tiêu chí hoàn thành:
- Chạy benchmark kiểm tra thời gian phản hồi API danh sách/form chính dưới 150ms trên tập dữ liệu seed 10.000 bản ghi.
- Build thành công toàn bộ Docker image production và chạy smoke test bằng `/browser`.
```