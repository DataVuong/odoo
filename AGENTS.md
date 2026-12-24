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
