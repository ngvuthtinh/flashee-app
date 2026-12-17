# Chi tiết từng Task (Notion Page Content)

Cập nhật lần cuối: 2026-12-18.

**Ký hiệu:** ✅ xong hết · 🟡 đang làm hoặc còn việc · ⬜ chưa bắt đầu. Trong mỗi task, mục **Còn lại** (việc chưa xong) luôn nằm trên mục **Đã xong**.

---

## Tổng quan trạng thái

| # | Task | Epic | Trạng thái | Còn lại |
|---|---|---|---|---|
| 1 | Setup Migration & Seed System | 1. Infra & DB | ✅ | |
| 2 | Standardize Schema & Audit Fields | 1. Infra & DB | ✅ | |
| 13 | Run PostgreSQL & Redis in Docker | 1. Infra & DB | 🟡 | Dựng lại trên laptop; (tuỳ chọn) tắt Postgres native |
| 14 | Tách cleanup job thành cron | 1. Infra & DB | 🟡 | Bật lịch chạy (hoãn có chủ đích đến khi chọn nơi deploy) |
| 15 | Gộp refresh token vào session & xoay có ngưỡng | 1. Infra & DB | 🟡 | Test thật xoay token; chạy migration trên laptop |
| 3 | Refactor Auth & Token Blacklist | 2. Auth & Users | ✅ | — |
| 4 | User Profile & Ranking System | 2. Auth & Users | 🟡 | Cơ chế ranking (bảng `user_profiles` đã có) |
| 11 | Auth Cleanup & Input Validation | 2. Auth & Users | ✅ | |
| 12 | Google OAuth 2.0 Login | 2. Auth & Users | 🟡 | ADR; 6 việc xử lý sau (unlink, race, hiển thị Google...) |
| 5 | Refactor Product - Variant & SKU Logic | 3. Catalog | 🟡 | API admin (làm sau giỏ hàng và checkout) |
| 6 | Cart Caching Layer | 4. Cart | ⬜ | Toàn bộ |
| 7 | Review & Optimize Indexes | 4. Cart | ⬜ | Toàn bộ |
| 8 | Create Transactions Table | 5. Orders | ✅ | |
| 9 | Multi-level Reviews | 5. Orders | ⬜ | Toàn bộ |
| 10 | Campaign & Promotion Module | 5. Orders | ⬜ | Toàn bộ |

---

## Lộ trình thực hiện tiếp theo

Nguyên tắc: làm CRUD trước, **gắn authorization vào từng endpoint ngay lúc viết** (không làm authorization thành một giai đoạn riêng). Mỗi tính năng dạy một khái niệm.

Mỗi endpoint mới hỏi 4 câu: công khai? / cần đăng nhập (`protect`)? / chỉ chủ sở hữu (kiểm tra ownership ở service, chống IDOR)? / chỉ admin (`protect` + `restrictTo('ADMIN')`)? Mặc định từ chối, route công khai phải chọn có chủ đích.

**Thứ tự theo hành trình khách hàng (xem → giỏ → mua), admin làm sau** vì admin chưa có người dùng và seed đã đủ dữ liệu để thử (có sẵn hàng giới hạn tồn kho 5 và 3 cho race condition). **Đang ở bước 6** (admin; bước 3 còn 3g, làm sau).

- [x] **1. Khép lại phần xem sản phẩm** (Task 5) ✅ (còn mục tuỳ chọn)
  - [x] Schema có ràng buộc + `is_active`; seed `004_products.sql` (13 sản phẩm, 33 variant, gồm sản phẩm ẩn và hàng giới hạn).
  - [x] `GET /api/product` (công khai, **cursor/keyset pagination**, tránh N+1) và `GET /api/product/:id`; frontend có trang danh sách, chi tiết và nút "Show more".
  - [x] Chốt "`Product ID` công khai, SKU nội bộ" (API đọc chỉ lộ `id`, giỏ hàng sẽ trỏ vào **variant id**).
  - [x] So sánh offset với keyset bằng `EXPLAIN ANALYZE` (300.000 sản phẩm giả trong transaction rồi `ROLLBACK`): `OFFSET 0` 0,13 ms; `OFFSET 250000` 182,7 ms (xử lý 250.020 nhóm rồi bỏ 250.000); keyset ở cùng vị trí 0,18 ms (`Index Cond: id > ...`).
  - [x] **Ảnh sản phẩm theo màu** (ảnh hiện là SVG placeholder): thêm `product_images.color` (NULL = không theo màu), mỗi product một thumbnail (partial unique index), seed `005_product_images.sql`, API danh sách / chi tiết / giỏ trả ảnh, frontend hiển thị và đổi ảnh theo màu.
  - [ ] (Tuỳ chọn, không chặn giỏ hàng) category / lọc / tìm kiếm, sắp xếp theo giá (cursor `(price, id)` có tie-breaker).
- [x] **2. Giỏ hàng** ✅ (cache Redis để sau)
  - [x] Migration `cart_items_quantity_check`; `GET /api/cart`, `POST /api/cart/items` (upsert, kiểm tra variant còn bán, giá lấy từ DB), `PATCH` / `DELETE /api/cart/items/:id`; tất cả `protect`, chủ sở hữu kiểm tra trong SQL.
  - [x] Frontend trang giỏ hàng.
  - [x] Kiểm tra **IDOR** bằng hai tài khoản: B (chưa có giỏ và đã có giỏ) `PATCH` / `DELETE` món của A đều 404, giỏ A không đổi; không token 401; chủ giỏ sửa/xoá được (13/13 đạt).
  - [ ] Cache Redis cho giỏ (để sau, Task 6); cập nhật `carts.updated_at` khi giỏ đổi (nếu cần).
  - [ ] Sửa `subtotal` của `GET /api/cart`: đang cộng cả món hết hàng (`FILTER` mới loại hàng ngừng bán, thiếu `v.stock_quantity > 0`).
  - [ ] Chặn số lượng vượt 99 khi thêm nhiều lần (`upsertItem` cộng dồn, validation chỉ kiểm từng request); quyết định có cho thêm variant đã hết hàng không.
- [ ] **3. Đơn hàng + checkout** 🟡: transaction, locking, race condition, idempotency, isolation level (Stage 2, lõi flash sale).
  - [x] 3a. Thiết kế API và schema đơn hàng: `POST /api/orders` (`protect`, body `cart_item_ids` + `shipping_address`); migration `add-order-constraints` (`order_code` NOT NULL, CHECK trạng thái và số tiền, mỗi variant một dòng trong đơn). Cột cho `Idempotency-Key` sẽ thêm ở 3f. Quy tắc: đơn tạo ở trạng thái `PENDING`, **gọi cổng thanh toán sau khi commit**, không nằm trong transaction (chưa có thanh toán).
  - [x] 3b. Checkout bản ngây thơ trong một transaction (đọc kho, tính ở app, ghi giá trị). Khách **chọn món trong giỏ** để thanh toán, món không chọn ở lại giỏ; frontend: checkbox ở giỏ, trang `/checkout` xem lại hoá đơn và nhập địa chỉ rồi mới "Place order".
    - [x] Đã đặt được đơn thật (`PENDING`, tổng đơn khớp tổng `order_items`).
    - [x] Test tuần tự (16/16 đạt): kho giảm đúng số lượng; món không chọn vẫn ở giỏ; đặt quá tồn kho ra 409 và **không** tạo đơn nào (rollback); món của user khác ra 404.
    - [ ] Ghi nhớ để xử lý sau: hai tab đặt cùng lúc có thể tạo hai đơn (3f); lỗi "Not enough stock" chưa nói món nào; giá đổi giữa lúc xem hoá đơn và lúc đặt thì server dùng giá mới mà không báo (có thể gửi kèm tổng đã thấy, lệch thì 409).
  - [x] 3c. Script `npm run test:oversell` (`backend/src/scripts/oversell.ts`): 20 khách, kho 5. Bản ngây thơ **fail** đúng như dự đoán: 3 lần chạy bán được 18, 20, 20 đơn; kho cuối 0, 2, 2 (lost update; `CHECK (stock >= 0)` không cứu được).
  - [x] 3d. So sánh ba cách, **có số đo** (thời gian, throughput): đọc rồi ghi; atomic conditional update (`... WHERE stock_quantity >= $q`, kiểm `rowCount`); `SELECT ... FOR UPDATE`. Ghi rõ chi phí: cả hai cách đúng đều serialize trên một dòng nóng, throughput của một SKU bị giới hạn bởi thời gian giữ transaction.
    - [x] Đọc rồi ghi (3c): bán 18, 20, 20 đơn cho 5 món; 98 đến 170 ms.
    - [x] Atomic conditional update (`decrementStock`, đang dùng): 3 lần đều đúng 5 đơn / 15 lỗi 409, kho 0; 50 đến 76 ms (20 request). Test tuần tự vẫn đạt.
    - [x] `SELECT ... FOR UPDATE OF v` + tính ở app: đúng ở mọi vòng nhưng chậm hơn. Bench 2 lượt, mỗi tình huống 10 vòng (thời gian cả đợt, trung bình 2 lượt; atomic → for update): 20 request/kho 5: 53 → 79 ms; 100/kho 5: 135 → 225 ms; 20/kho 20: 103 → 110 ms; 100/kho 100: 444 → 521 ms (khoảng 225 → 190 đơn/giây). Chênh lớn nhất khi phần lớn bị hết hàng: `FOR UPDATE` bắt cả request bị từ chối xếp hàng chờ khoá. **Giữ `decrementStock`.** (Đo trên máy local, app và DB cùng máy.)
  - [x] 3e. Đơn nhiều variant: `npm run test:deadlock` (20 khách mua 2 món, nửa bỏ vào giỏ theo thứ tự ngược). Trước khi sửa: 12 đến 17 đơn lỗi 500, Postgres đếm 12 đến 17 deadlock, 4 đến 8 giây. Sau khi khoá theo `product_variant_id`: 20/20 đơn, 0 deadlock, 115 đến 140 ms. **Quy ước:** chỗ nào khoá nhiều variant (huỷ đơn, nhập hàng) cũng phải theo thứ tự `variant_id`.
  - [x] 3f. Header `Idempotency-Key` (backend): UNIQUE `(user_id, key)`, lưu cùng transaction với đơn, gửi lại trả **đơn cũ**, cùng key khác nội dung → 422. `npm run test:double`: 10 request cùng key đều 201 và cùng một đơn; không key thì 1 đơn + 9 lỗi 409; đơn thất bại không chiếm key.
    - [x] Frontend gửi header (`CheckoutPage`: cùng nội dung đơn thì gửi lại dùng key cũ, đổi nội dung thì key mới). Key nằm trong bộ nhớ trang, F5 thì mất (khi đó còn lớp chặn 409 theo món trong giỏ).
    - [x] Frontend có vòng xoay và khoá nút ở các thao tác đang chờ server (chỉ là trải nghiệm, server vẫn là lớp bảo vệ thật).
    - [ ] Chưa làm: key không bao giờ hết hạn (hệ thống thật thường giữ khoảng 24 giờ).
  - [ ] 3g. Isolation levels (`READ COMMITTED` / `REPEATABLE READ` / `SERIALIZABLE`). *Để sau, không chặn thanh toán.*
**Phạm vi đã chốt: giữ một thương hiệu** (không làm nhiều shop như Shopify). "Người bán" là `ADMIN`; chuyện nhiều shop chỉ viết trong tài liệu thiết kế (bước 7).

- [x] **4. Thanh toán (cổng giả)** ✅ (còn 4f): ACID trong DB; giữa hai hệ thống dùng retry, idempotency, đối soát. Không cần admin trước.
  - [x] 4.0. **State machine** của order và payment: liệt kê trạng thái, chuyển được từ đâu sang đâu, ai chuyển (kể cả huỷ, hết hạn, hoàn tiền). Làm **trước** webhook; thêm trạng thái còn thiếu bằng migration, mỗi lần chuyển là `UPDATE ... WHERE status = <trạng thái cũ>`. (Migration `add-payment-constraints`: thêm `REFUNDED`, `CHECK` tổ hợp `status` / `payment_status`.)
  - [x] 4a. Migration ràng buộc cho `payments` (trạng thái, một `PENDING` và một `SUCCEEDED` mỗi đơn, `transaction_id` UNIQUE). Thêm bảng log `payment_transactions` (chỉ thêm dòng, UNIQUE `(gateway_name, transaction_code)`), dùng ở 4c.
  - [x] 4b. `POST /api/orders/:id/payments` (chủ đơn; số tiền lấy từ DB; gọi lại trả cùng một thanh toán đang chờ). Đã test 12/12: 10 request đồng thời ra một thanh toán, đơn người khác 404, đơn đã huỷ 409.
  - [x] 4c. Webhook có chữ ký HMAC; script đóng vai cổng; chuyển đơn sang `PAID` trong một transaction. `POST /api/webhooks/payment` (đứng trước `express.json()`), log vào `payment_transactions`. Script đóng vai cổng: `npm run gateway`.
  - [x] 4d. Test webhook gọi nhiều lần (tuần tự và đồng thời), sai chữ ký, sai số tiền, đơn đã huỷ. Đạt 19/19: sai/thiếu chữ ký 401; sai số tiền bỏ qua nhưng vẫn log; lặp trả `duplicate`; đơn đã huỷ thành `CANCELLED`/`PAID`; 10 webhook đồng thời chỉ một cái có hiệu lực, không deadlock.
  - [x] 4e. Job huỷ đơn quá hạn chưa trả và **hoàn kho** (khoá theo `variant_id`). `npm run job:expire-orders` (hạn `ORDER_PAYMENT_TIMEOUT_MINUTES` = 15, advisory lock 727002). Đã test cả hai thứ tự đua với webhook. **Chưa bật lịch** (giống job cleanup).
  - [ ] 4f. (Sau) sandbox thật; đối soát; cảnh báo khi có tiền cần hoàn. Frontend đã có nút **Pay now**.
- [x] **5. Đơn hàng sau khi đặt** ✅
  - [x] 5a. `GET /api/orders` (đơn của mình, cursor pagination) và `GET /api/orders/:id` (chủ đơn, IDOR). Đạt 17/17.
    - [x] Trang lịch sử đơn và chi tiết đơn ở frontend.
    - [ ] Index cho danh sách: câu đang sắp theo `id`, index sẵn có là `(user_id, created_at)`; kiểm tra bằng `EXPLAIN` trên dữ liệu lớn.
  - [x] 5b. Khách huỷ đơn chưa trả (`POST /api/orders/:id/cancel`): hoàn kho một lần dù bấm nhiều lần. Admin huỷ đơn đã trả nằm trong 5c.
  - [x] Sửa lệch giờ: 40 cột `timestamp` đổi sang `timestamptz` (migration `timestamps-to-timestamptz`). Cột thời gian mới luôn dùng `timestamptz`.
  - [x] 5c. Admin hoàn tiền (`POST /api/orders/:id/refund`, `restrictTo('ADMIN')`): ba chặng lặp lại được, gọi cổng ngoài transaction. 5b + 5c đạt 30/30 (gồm 10 request đồng thời và đua với webhook).
- [ ] **6. Admin (người bán)** 🟡: tất cả `protect` + `restrictTo('ADMIN')`.
  - [x] 6a. Quản lý tồn kho: `GET /api/admin/variants` và `POST /api/admin/variants/:id/receipts` (cộng dồn, mã phiếu `reference` UNIQUE chống cộng hai lần, bảng `stock_receipts` làm nhật ký). Cả router `/api/admin` dùng `protect` + `restrictTo`. Danh sách trả thêm `product_id` (FE cần để gọi `PUT` / `DELETE` sản phẩm). Đạt 24/24.
  - [x] 6b. `POST/PUT/DELETE /api/admin/products`: tạo product kèm variants trong một transaction, soft delete qua `is_active`, lỗi UNIQUE → 409. Thêm `GET /api/admin/products/:id` (đọc cả sản phẩm đã ẩn, kèm `description`, để form sửa điền sẵn vì `PUT` thay cả `description`). Đạt 41/41.
  - [x] 6c. Quản lý đơn: `GET /api/admin/orders(/:id)` (lọc `status`, `fulfillment_status`), `POST .../ship`, `.../deliver`, `.../cancel`. Cột `fulfillment_status` riêng (`UNFULFILLED` → `SHIPPED` → `DELIVERED`), đơn đã gửi không huỷ/hoàn tiền được nữa. Danh sách và chi tiết đơn của admin trả thêm `user_id`, `customer_email`, `customer_banned_at` (FE cần cho nút ban / unban). Đạt 44/44.
  - [x] 6d. Báo cáo doanh thu: `GET /api/admin/reports/revenue/daily` và `/products` (`from`, `to` bắt buộc, `tz` tuỳ chọn, `limit` cho sản phẩm). Doanh thu = đơn `status = PAID` (đơn hoàn tiền, đơn tiền về sau khi huỷ, đơn chưa trả đều không tính). Cột `orders.paid_at` do `markPaid` ghi, CHECK: đơn `PAID` phải có `paid_at`. Ngày tính theo múi giờ, mặc định `BUSINESS_TIME_ZONE` (`Asia/Ho_Chi_Minh`), tên được Postgres kiểm tra qua `pg_timezone_names` (Node `Intl` thiếu `UTC` và `Asia/Ho_Chi_Minh`). Đạt 36/36.
    - `EXPLAIN ANALYZE` trên 300.000 đơn: khoảng 3 ngày 15,0 → 2,9 ms nhờ partial index `orders_paid_at_idx (paid_at) WHERE status = 'PAID'` (đã có migration); khoảng 1 tháng chỉ 19,6 → 16,4 ms; báo cáo theo sản phẩm tốn chủ yếu ở việc đọc `order_items`.
  - [x] 6e. Ban / unban: cột `users.banned_at`; `POST /api/admin/users/:id/ban` và `/unban`. Ban ghi `banned_at` rồi thu hồi mọi session (chạy lại được, ban hai lần không đổi giờ); không ban được admin; chặn ở `login` (sau khi kiểm tra mật khẩu), `refresh` (401) và Google login (`account_banned`). Đạt 26/26.
    - Test đua (ban lúc đang login) tìm ra khe hở: `login` đọc user trước khi bcrypt chạy ~250ms. Đã vá bằng cách `sessionRepository.findActiveById` JOIN `users.banned_at`, nên session lọt qua khe không dùng được (kiểm tra tại lúc dùng, giống Django / Devise).
    - Còn tồn dư: session lọt qua khe vẫn `revoked_at = NULL`, nếu admin unban thì dùng lại được. Muốn kín hẳn: `FOR SHARE` trên dòng user trong `startSession`. Frontend chưa có thông báo cho mã `account_banned`.
  - [ ] Làm sau: mã vận đơn, giao từng phần, trả hàng, hãng vận chuyển báo qua webhook, hiển thị trạng thái giao hàng ở trang đơn của khách.
  - [ ] **6f. Phân quyền theo vai trò (quan trọng)**: thay `restrictTo('ADMIN')` (hiện chỉ có `ADMIN` / `CUSTOMER`) bằng vai trò và quyền cụ thể. Ví dụ: chủ shop (tất cả), quản lý sản phẩm, kho (nhập hàng, tồn kho), chăm sóc khách (xem đơn, huỷ, hoàn tiền), kế toán (báo cáo).
    - Cần: bảng vai trò → quyền, middleware `requirePermission(...)`, ràng buộc cho `users.role`, test từng vai trò vào đúng chỗ và bị chặn đúng chỗ (401 / 403).
    - Cân nhắc: `role` nằm trong JWT nên đổi quyền phải đăng nhập lại; có thể kiểm tra quyền lúc request (kèm cache như session). Không cho tự đổi quyền của mình, và chỉ chủ shop được ban hoặc đổi quyền admin khác.
  - [ ] **6g. Tạo tài khoản nhân viên (quan trọng)**: admin tạo tài khoản nhân viên ngay trong trang quản trị, không sửa database bằng tay. Làm **sau 6f** vì phải có vai trò để gán.
    - `POST /api/admin/users` (chọn vai trò) và danh sách user có `user_id` (cho nút ban ở FE). Cách tạo: mời qua email (link đặt mật khẩu có hạn, dùng một lần), hoặc đặt mật khẩu tạm và bắt đổi ở lần đăng nhập đầu.
    - Đăng ký công khai vẫn luôn ra `CUSTOMER`; chỉ tài khoản có quyền mới tạo được nhân viên.
  - [ ] **6h. Quản lý variant và ảnh của sản phẩm** (FE đang thiếu API để làm các màn này):
    - Mở rộng `GET /api/admin/products/:id`: trả thêm `variants: [{ id, sku, color, size, price, stock_quantity, is_active }]` và `images: [{ color, image_url, is_thumbnail }]`; chạy cả với sản phẩm đã ẩn (ảnh công khai thì sản phẩm ẩn không có).
    - `POST /api/admin/products/:id/variants`: body `{ sku, price, stock_quantity, color?, size? }`; 409 khi trùng SKU hoặc trùng color + size, giống lúc tạo sản phẩm.
    - `PUT /api/admin/variants/:id`: chỉ sửa `price` và `is_active`. Không cho sửa `stock_quantity` trực tiếp (tồn kho chỉ đổi qua phiếu nhập hàng). Đổi giá không làm sai đơn cũ vì `order_items.unit_price` đã lưu giá lúc mua, nhưng giỏ hàng đang có món đó sẽ lấy giá mới.
    - Upload ảnh mới là bài riêng, làm sau (nhận file, kiểm tra loại và dung lượng, chọn nơi lưu). Hiện ảnh chỉ là file SVG trong `frontend/public`.
- [ ] **7. Tài liệu thiết kế** ⬜
  - [ ] Kiến trúc hệ thống và database schema (`dbdiagram.md` đã có).
  - [ ] State machine, cách xử lý tồn kho khi mua đồng thời (có số đo ở 3c, 3d, 3e), webhook gọi nhiều lần.
  - [ ] Vấn đề scale khi nhiều shop và nhiều đơn (thiết kế `shop_id`, cách ly dữ liệu, dòng nóng, connection pool, queue, cache).
  - [ ] Logging và audit log (ai đổi gì, lúc nào).
  - [ ] Danh sách các case lỗi và cách xử lý.
  - [ ] ADR cho các quyết định auth (Task 12).
- [ ] **8. Error shape nhất quán** cho mọi endpoint (làm lúc nào cũng được, rõ giá trị hơn khi đã có nhiều endpoint).

**Có thể làm thêm (không chặn các bước trên):**
- [ ] 3g isolation levels; `Idempotency-Key` hết hạn.
- [ ] Hai lỗi giỏ hàng ở bước 2 (`subtotal` cộng món hết hàng; số lượng vượt 99).
- [ ] Rate limiting cho login và checkout; cache sản phẩm / giỏ bằng Redis; queue cho việc chạy nền (Stage 3).
- [ ] Test tự động (unit, integration), health / readiness check, structured logging (Stage 4).
- [ ] Cookie-based session để so với session-in-JWT.
- [ ] Nợ hạ tầng: laptop, lịch chạy cleanup, test xoay refresh token (Task 13, 14, 15).
- [ ] Category / lọc / tìm kiếm / sắp xếp theo giá; review index (Task 7); review sản phẩm, khuyến mãi (Task 9, 10).
- [ ] **Đa ngôn ngữ (vi / en)**, làm sau phần thanh toán:
  - Chọn ngôn ngữ: lựa chọn của người dùng → header `Accept-Language` hoặc `?lang=` → mặc định `vi`; chỉ nhận giá trị trong danh sách cho phép.
  - FE: chữ giao diện, ngày giờ, tiền. BE: dữ liệu trong DB, email; lỗi trả **mã** để FE dịch.
  - BE: bảng `product_translations (product_id, locale, name, description)`, `LEFT JOIN` + `COALESCE` để thiếu bản dịch thì dùng bản gốc.
  - Khi có cache: ngôn ngữ phải nằm trong khoá cache (hoặc `Vary: Accept-Language`); cân nhắc cột `users.language` cho email.

---

## EPIC 1: INFRASTRUCTURE & DATABASE MIGRATION

### 1. Setup Migration & Seed System · ✅

**Mục tiêu:** Quản lý vòng đời thay đổi của Database mà không bao giờ xóa/drop database gốc.

**Đã xong:**
- [x] Tạo bảng hệ thống `_migrations` (các trường: `id`, `name`, `applied_at`).
- [x] Viết hàm quét thư mục migration: so khớp file trong thư mục với bản ghi trong DB, chỉ chạy các file chưa thực thi.
- [x] Đảm bảo mỗi lần thêm sửa bảng phải tạo file migration mới có đánh số thứ tự (hoặc timestamp).
- [x] Xây dựng script `seed` chuẩn để nạp dữ liệu mẫu ban đầu: Tài khoản Admin mặc định, danh sách Quốc gia (`country_code`), danh mục sản phẩm gốc.

### 2. Standardize Schema & Audit Fields · ✅

**Mục tiêu:** Đồng bộ hóa quy chuẩn đặt tên và trường theo dõi kiểm toán.

**Đã xong:**
- [x] Đổi tên toàn bộ cột khóa chính về dạng **`id`** (thay vì `user_id`, `product_id`, `order_id`...). Khóa ngoại vẫn giữ nguyên tiền tố bảng cha.
- [x] Bổ sung 2 cột **`created_at`** và **`updated_at`** cho tất cả các bảng.
- [x] Bổ sung cột **`country_code`** (chuẩn ISO 2–3 ký tự: `VN`, `US`...) vào bảng `countries`, đánh ràng buộc `NOT NULL` và `UNIQUE`.
- [x] Loại bỏ logic query tự do theo tên quốc gia, bắt buộc client gửi `country_code` từ danh sách chọn cố định.

### 13. Run PostgreSQL & Redis in Docker · 🟡

**Mục tiêu:** Môi trường dev giống hệt nhau giữa PC và laptop, dựng lại bằng một lệnh, không cài Postgres/Redis thẳng vào Windows.

**Còn lại:**
- [ ] Laptop: `git pull`, sửa `backend/.env` (`DB_PORT=5433`, user/password/db khớp compose), `docker compose up -d`, `npm run db:migrate`, `npm run db:seed`.
- [ ] (Tuỳ chọn) Tắt service Postgres native `postgresql-x64-18` (đặt Startup type = Manual) khi mọi thứ ổn; nó hiện chỉ giữ cổng 5432 và chứa dữ liệu dev cũ.

**Đã xong:**
- [x] `backend/docker-compose.yml`: service `redis` (redis:7-alpine, AOF + volume `redis-data`) và `postgres` (postgres:18, volume `postgres-data` gắn ở `/var/lib/postgresql`, healthcheck `pg_isready`, biến `POSTGRES_USER/PASSWORD/DB` lấy từ `backend/.env` dùng chung với app, cổng `${DB_PORT}` = `5433` để không đụng Postgres native ở 5432).
- [x] Dựng DB trống trong Docker: `npm run db:migrate` (16 migration chạy sạch từ đầu) + `npm run db:seed`; dữ liệu dev cũ ở Postgres native được bỏ (không chuyển sang). Backend kết nối Docker qua `DB_PORT=5433`, `.env.example` đã cập nhật.
- [x] Cập nhật `CLAUDE.md` mục "Local DB" (đã ghi Postgres chạy trong Docker, cổng 5433).
- [x] Viết phần "Getting started" cho `README.md`: `copy .env.example .env` rồi điền giá trị riêng (cả `JWT_SECRET` và Google OAuth), `docker compose up -d`, migrate, seed, `npm run dev`.

**Ghi nhớ:**
- `POSTGRES_USER/PASSWORD/DB` chỉ áp dụng **lần khởi tạo volume đầu tiên**: đổi `.env` sau đó không đổi tài khoản trong DB. Muốn đổi dùng `ALTER USER ... PASSWORD ...` hoặc `docker compose down -v` (mất dữ liệu). Tài khoản và mật khẩu là thật (Postgres vẫn kiểm tra), chỉ khác là mình tự chọn lúc tạo container.
- Dữ liệu nằm trong volume trên từng máy, **không** nằm trong git: người clone về tự dựng bằng migrate + seed (dữ liệu bạn tự tạo lúc dev không đi theo).
- Terminal VS Code mở trước lúc cài Docker không nhận lệnh `docker`: dùng PowerShell ngoài hoặc mở lại VS Code. Chạy `docker compose` phải đứng trong `backend`.
- Công cụ xem trực quan: RedisInsight / extension Redis cho VS Code (kết nối `127.0.0.1:6379`, không user/mật khẩu), DBeaver hoặc dbdiagram.io (dán `dbdiagram.md`) cho Postgres.

### 14. Tách cleanup job thành cron chạy song song với backend · 🟡

**Mục tiêu:** Dọn dữ liệu chết (`sessions`) bằng một tiến trình **độc lập** với API, để có nhiều lựa chọn hơn khi deploy.

**Vì sao tách:** trước đây `cleanupService.start()` chạy bằng `setInterval` **trong chính API process** (`index.ts`). Hệ quả: nhiều instance API thì job chạy trùng; job gắn với vòng đời của API (API restart/deploy thì lịch dọn bị reset); không cho phép scale API và job riêng; không tận dụng được scheduler của nền tảng (cron, CronJob, Task Scheduler).

**Còn lại:**
- [ ] **Bật lịch chạy (chưa làm, có chủ đích):** hiện cleanup **không tự chạy**, chạy tay bằng `npm run job:cleanup`. Khi deploy chọn bộ lập lịch theo nền tảng: dev (Windows Task Scheduler chạy `npm run job:cleanup` mỗi 6 giờ, nhớ đặt thư mục làm việc là `backend`); VM + Docker Compose (service vòng lặp hoặc cron gọi `docker compose run --rm`); Kubernetes CronJob (`concurrencyPolicy: Forbid`); scheduler của nền tảng (Railway, Render, Cloud Run Jobs...); hoặc `pg_cron` nếu dọn hoàn toàn trong DB. Docker không tự chạy theo lịch, cần có bộ lập lịch. Dockerfile cho backend sẽ viết khi chọn nơi deploy.

**Đã xong:**
- [x] Entry point độc lập `backend/src/jobs/cleanup.ts`, chạy **một lần rồi thoát** (run-once), script `npm run job:cleanup`; dùng `cleanupService.run`.
- [x] Gỡ `cleanupService.start()` và `setInterval` khỏi `index.ts` (API không còn tự dọn).
- [x] Job đóng kết nối `pool` trong `finally` để process thoát ngay (không import Redis vì không cần); lỗi thì `process.exitCode = 1`; luôn log số session đã xoá.
- [x] Số ngày giữ session đã revoke ra cấu hình: `CLEANUP_REVOKED_RETENTION_DAYS` (mặc định 7) trong `.env` / `.env.example`. Chu kỳ không còn trong code vì do bộ lập lịch quyết định.
- [x] Chống chạy trùng: `pg_try_advisory_lock(727001)` trong `cleanupService` (lấy và nhả bằng cùng một `client`); chạy chồng thì bản sau bỏ qua; khoá tự nhả khi connection đứt.
- [x] Cập nhật `CLAUDE.md` (mục Cleanup job), `README.md`, và ghi chú cleanup ở Task 12.

**Ghi nhớ:**
- Câu `DELETE` hiện tại **idempotent** (chạy lặp vẫn đúng) nên chạy trùng chỉ thừa chứ không sai.
- Khi bảng lớn, nên xoá theo **lô** (batch, `LIMIT`) để không giữ lock quá lâu.
- Sau khi gộp refresh token vào `sessions` (Task 15), job chỉ còn dọn một bảng bằng một câu `DELETE` (session hết hạn hoặc đã revoke quá 7 ngày).
- Run-once là lựa chọn để mọi nơi deploy đều dùng được: cùng một lệnh, chỉ đổi bộ lập lịch; exit code cho scheduler biết thành công hay lỗi.
- Lớp chống chạy chồng ở DB (advisory lock) bổ sung cho lớp ở nền tảng (ví dụ `concurrencyPolicy: Forbid` của CronJob), còn bảo vệ được cả khi ai đó chạy tay lúc job đang chạy.

### 15. Gộp refresh token vào session & xoay có ngưỡng · 🟡

**Mục tiêu:** Theo góp ý của anh mentor: mỗi session chỉ có **một** refresh token đang sống, và F5 không được làm cấp lại refresh token.

**Vấn đề trước đó:** `/refresh` xoay token ở mọi lần gọi mà frontend gọi nó mỗi lần F5 (access token nằm trong RAM), nên mỗi F5 ghi thêm một dòng `refresh_tokens` và đặt cookie mới; bảng phình ra và phải có job dọn.

**Đã chốt:** một user có nhiều session; mỗi session có đúng một refresh token đang sống (nằm ngay trong dòng `sessions`); cùng thiết bị, cùng tài khoản đăng nhập lại thì thêm một session mới; hướng A (xoay có ngưỡng).

**Còn lại:**
- [ ] Test thật: F5 nhiều lần thì `token_hash` không đổi và không có `Set-Cookie` mới; `UPDATE sessions SET token_issued_at = now() - interval '2 hours'` rồi F5 thì token xoay và `previous_token_hash` nhận hash cũ; dùng lại token cũ thì session bị thu hồi; logout rồi F5 về trang đăng nhập.
- [ ] Chạy migration trên laptop (xem Task 13).

**Đã xong:**
- [x] Migration `merge-refresh-tokens-into-sessions`: thêm `token_hash` (UNIQUE), `previous_token_hash` (có index), `token_issued_at`, `expires_at` vào `sessions` và bỏ bảng `refresh_tokens` (xoá hết session cũ nên mọi người đăng nhập lại; chỉ ổn ở DB dev). `Down` dựng lại bảng cũ.
- [x] `sessionRepository`: `create` nhận `tokenHash` + `expiresAt`; thêm `findByTokenHash`, `findByPreviousTokenHash`, `rotate`; `deleteDead` còn một câu `DELETE`. Bỏ `RefreshToken` repository và model.
- [x] `rotate` là compare-and-swap (optimistic concurrency): `UPDATE sessions SET previous_token_hash = token_hash, token_hash = <mới>, ... WHERE id = $1 AND token_hash = <cũ> AND revoked_at IS NULL`, trả `true` nếu `rowCount === 1`. Không cần transaction vì một câu `UPDATE` đã nguyên tử.
- [x] `authService`: `startSession` tạo session kèm refresh token bằng một `INSERT`; `refresh` tra theo `token_hash`, nếu không thấy thì tra `previous_token_hash` (dùng lại token cũ thì thu hồi session + 401), chỉ xoay khi token cũ hơn `REFRESH_ROTATE_AFTER_MS` (1 giờ), `rotate` thua cuộc thì chỉ trả access token; `logout` tìm session theo `token_hash`; `refresh` bỏ tham số `userAgent`.
- [x] `sessionService.revoke` / `revokeAllByUser` chỉ còn một bảng (bỏ transaction), vẫn xoá cache Redis sau khi Postgres xong.
- [x] Controller `/refresh`: chỉ `res.cookie(...)` khi vừa xoay (`result.refreshToken` có giá trị); nhánh body trả `refreshToken` chỉ khi vừa xoay.

**Ghi nhớ:**
- Đánh đổi: phát hiện đánh cắp yếu hơn (chỉ nhớ **một** thế hệ token trước; trong khoảng ngưỡng hai bên dùng chung một token không bị phát hiện; không còn lịch sử token để điều tra). Ngưỡng nhỏ thì gần xoay-mỗi-lần, ngưỡng lớn thì ít ghi hơn.
- `token_issued_at` ghi bằng `new Date()` của Node (không dùng `NOW()`) để cùng nguồn đồng hồ với phép so sánh `Date.now()`, vì cột `timestamp` không có múi giờ.
- Hai tab cùng xoay một lúc: tab thua chỉ nhận access token (cookie mới đã do tab kia đặt). Tab còn dùng token cũ đúng lúc vừa xoay có thể bị coi là "dùng lại" và bị revoke session (hiếm, có thể thêm khoảng ân hạn sau).
- Cần ghi vào ADR: lý do gộp, giới hạn "nhớ một thế hệ", ngưỡng đã chọn.

---

## EPIC 2: AUTHENTICATION & USERS

### 3. Refactor Auth & Token Blacklist · ✅

**Mục tiêu:** Tăng cường an toàn xác thực và kiểm soát thu hồi phiên đăng nhập.

**Còn lại:**
- [x] **Admin thu hồi session (ban user):** làm ở Task 6e (`POST /api/admin/users/:id/ban`, `/unban`, cột `users.banned_at`; ban thu hồi mọi session và chặn `login`, `refresh`, Google login). `POST /logout-all` của khách giữ nguyên, chỉ thu hồi session của chính người gọi.

**Đã xong:**
- [x] Thống nhất thuật toán băm mật khẩu chuẩn (Argon2id hoặc Bcrypt với cost factor ≥ 12).
- [x] Lưu refresh token (chỉ hash) gắn với `user_id`, thông tin thiết bị/User-Agent, thời gian hết hạn (`expires_at`): ban đầu là bảng `refresh_tokens`, sau đó **gộp vào `sessions`** (mỗi session một refresh token, xem Task 15).
- [x] Cơ chế thu hồi access token: làm blacklist `jti` trước (Postgres, rồi chuyển sang Redis `revoked:<jti>` + TTL), sau đó **thay bằng session** (xem phần "Session-based revocation" bên dưới) vì blacklist không thu hồi hàng loạt được và mất dữ liệu Redis thì token sống lại. Đã bỏ `jti`/`jwtid`, `revokedTokenRepository` và bảng `revoked_tokens`.

**Refresh token rotation (xong):**
- [x] A. Tạo `database/transaction.ts` với `withTransaction` (BEGIN/COMMIT/ROLLBACK + `client.release()`), export kiểu `Db = Pool | PoolClient`.
- [x] B. (lịch sử) `refreshTokenRepository` nhận thêm tham số `db: Db = pool`; thêm `revokeAllByUserId`. Repository này đã bỏ khi gộp vào `sessions` (Task 15).
- [x] C. `authService.refresh` (theo mô hình sau khi gộp, Task 15): tra theo `token_hash`, không thấy thì tra `previous_token_hash` (dùng lại token cũ → thu hồi **session** + 401); session đã revoke hoặc hết hạn → 401; hợp lệ → luôn cấp access token mới (cùng `sid`), chỉ xoay refresh token khi đã cũ hơn ngưỡng 1 giờ.
- [x] D. Controller + route `POST /api/auth/refresh`.
- [x] E. `POST /api/auth/logout`: thu hồi session của refresh token (hoặc `sid` của access token nếu không có refresh token), nên access token cũ chết ngay.
- [x] Test Postman: R1 → R2 OK; dùng lại R1 → 401 và R2 cũng bị revoke.
- [x] Rút `JWT_EXPIRES_IN` xuống ~15m sau khi `/refresh` chạy được.
- Ghi nhớ: race khi 2 request cùng xoay một refresh token được xử lý bằng `UPDATE ... WHERE token_hash = <cũ>` (optimistic concurrency, Task 15): request thua chỉ nhận access token. `SELECT ... FOR UPDATE` (pessimistic) vẫn là chủ đề so sánh ở Stage 2.

**Session-based revocation (session-in-JWT, thu hồi access token ngay):**

Thiết kế: JWT chứa `sid`; session là một dòng trong Postgres (nguồn sự thật), Redis là cache-aside (`session:<sid>` → `userId`, TTL 300s). Allow-list: "không có trong cache" nghĩa là *chưa biết* nên hỏi Postgres, nhờ đó Redis mất dữ liệu không làm ai bị đăng xuất hay token đã thu hồi sống lại. Một user có nhiều session, mỗi session có đúng một refresh token đang sống (nằm ngay trong dòng `sessions`, xem Task 15; trước đó là bảng `refresh_tokens` nhiều dòng cho mỗi session).
- [x] Migration `create-sessions`: bảng `sessions (id = sid, user_id, user_agent, revoked_at, created_at, updated_at)` + trigger + index `user_id`; thêm `refresh_tokens.session_id` NOT NULL (FK `ON DELETE CASCADE`, đã xoá refresh token cũ khi migrate, chỉ ổn ở DB dev). Cột và bảng này sau đó được thay bởi migration `merge-refresh-tokens-into-sessions` (Task 15).
- [x] Model `Session`; `sessionRepository` (`create`, `findActiveById`, `revoke`, `revokeAllByUserId` trả danh sách `sid`); `sessionCacheRepository` (`get`/`set`/`delete`); (`refreshTokenRepository` thời đó nhận `sessionId` và có `revokeAllBySessionId`; về sau được gộp vào `sessionRepository`, Task 15).
- [x] `startSession` trong `authService`: login/register/Google tạo session kèm refresh token (một `INSERT`; `register` vẫn nằm trong transaction cùng với việc tạo user); `generateToken(userId, role, sessionId)` đưa `sid` vào JWT; `/refresh` giữ nguyên `session_id` và kiểm tra session còn hiệu lực (đọc thẳng Postgres, không qua cache vì hiếm và là cổng cấp token mới).
- [x] `protect` gọi `sessionService.isActive(sid, userId)`: Redis hit thì so `userId`; miss thì hỏi Postgres rồi nạp lại cache; token không có `sid` bị từ chối. `req.user` có `sid` (`types/express.d.ts`).
- [x] `sessionService.revoke(sessionId)` / `revokeAllByUser(userId)`: cập nhật Postgres (một bảng sau khi gộp refresh token, không cần transaction), **sau khi xong** mới `DEL` cache Redis.
- [x] `/logout` thu hồi session; reuse detection thu hồi đúng session bị lộ (không phải mọi session của user); `POST /api/auth/logout-all` (có `protect`) thu hồi mọi session của chính người gọi.
- [x] Chịu lỗi Redis: `disableOfflineQueue: true` để lệnh lỗi nhanh thay vì treo; lỗi đọc cache = miss (hỏi Postgres), lỗi ghi/xoá cache chỉ log. **Không bắt lỗi Postgres** (nuốt lỗi trong transaction làm `COMMIT` thành `ROLLBACK` âm thầm).
- [x] Dọn blacklist cũ: bỏ `jti`/`jwtid`, `RevokedToken.ts`, kiểm tra blacklist trong `protect`; migration `drop-revoked-tokens`.
- [x] Migration `drop-revoked-tokens` và `create-sessions` đã chạy trên PC (DB Docker mới, 16 migration, không còn bảng `revoked_tokens`). Laptop: xem Task 13.
- [x] Đã xác nhận thật (PC): đăng ký tạo 1 session + refresh token cùng `session_id`; `/refresh` bằng cookie xoay refresh token nhưng giữ nguyên session; access token mang `sid` (hạn 900s, không còn `jti`); key `session:<sid>` xuất hiện trong Redis (RedisInsight) với giá trị là `userId` và TTL ~300.
- [x] Test thật (đã chạy xong): logout → `/me` bằng token cũ 401 ngay; hai session rồi `/logout-all` → cả hai 401; dùng lại refresh token cũ → session bị thu hồi; `docker compose stop` (Redis) → `/me` vẫn 200 qua Postgres, log `Session cache read failed`; `UPDATE sessions SET revoked_at = now()` trực tiếp thì `/me` vẫn 200 cho đến khi `DEL session:<sid>` hoặc hết TTL.

**Ghi nhớ:** `DEL` cache lỗi lúc thu hồi thì cache cũ còn "hợp lệ" tối đa 300s (TTL là lưới an toàn); cache-aside có race giữa lúc nạp lại và lúc thu hồi (xử lý ở Stage 2); sau khi Redis restart nhiều request cùng miss dồn xuống Postgres (thundering herd, Stage 3); session có `expires_at` (30 ngày, gia hạn mỗi lần xoay refresh token); `sessions` có job dọn (`npm run job:cleanup`, xem Task 14, chưa bật lịch).

### 4. User Profile & Ranking System · 🟡

**Mục tiêu:** Phân tách dữ liệu tài khoản và quản lý hạng thành viên.

**Còn lại:**
- [ ] Thiết kế cơ chế User Ranking (Bạc, Vàng, Kim Cương...) để áp dụng chính sách chiết khấu/ưu đãi.

**Đã xong:**
- [x] Tạo bảng `user_profiles`: Chứa thông tin cá nhân (họ tên, ngày sinh, avatar, bio...), liên kết 1-1 với `users` (migration `create-table-user-profiles` + seed `003_user_profiles.sql`; chưa có API).

### 11. Auth Cleanup & Input Validation · ✅

**Mục tiêu:** Xử lý các điểm yếu phát hiện khi review auth hiện tại; làm xong refresh token (Task 3) trước rồi mới làm task này.

**Đã xong:**
- [x] `login` trả `200` thay vì `201`.
- [x] Chống timing attack ở `login`: luôn chạy `bcrypt.compare` (hash giả khi email không tồn tại), gộp 2 nhánh `throw` thành một.
- [x] `DUMMY_HASH` tính 1 lần ở cấp module (không đặt trong hàm vì `hashSync` chặn event loop).
- [x] `user_agent`: cắt còn tối đa 255 ký tự (cột `varchar(255)`) bằng hàm `getUserAgent(req)` dùng chung cho register/login/refresh (refresh sẽ dùng khi làm phần D).
- [x] Tạo class `AppError` (statusCode + message) thay cho `const error: any = new Error(...)` lặp lại; `errorHandler` trả lỗi theo một shape thống nhất.
- [x] Middleware validate đầu vào (email, password, phone_number...) trả 400 kèm lỗi theo từng field; quyết định tự viết hay dùng `zod`. (tự viết: `validation/validate.ts` + `middleware/validateBody.ts`)
- [x] `register`: bắt lỗi UNIQUE (`23505`) khi 2 request cùng email → trả 400 thay vì 500 (race check-then-act; UNIQUE trong DB là trọng tài cuối).
- [x] `protect` chặn được token đã thu hồi bằng cách kiểm tra session (`sid`, xem Task 3); Redis cache-aside giúp không phải query Postgres ở mỗi request.

### 12. Google OAuth 2.0 Login · 🟡

**Mục tiêu:** Cho phép đăng nhập bằng tài khoản Google, làm sau khi xong Task 11.

**Quyết định thiết kế (ADR tóm tắt):**
- Google chỉ xác thực danh tính; sau đó hệ thống cấp access/refresh token **của chính mình** (luồng OAuth hội tụ về cùng `issueRefreshToken` với login mật khẩu).
- Lưu danh tính ở bảng riêng `oauth_accounts (provider, provider_user_id = sub)`, không thêm cột vào `users`; `users.password` và `phone_number` nullable.
- Email đã đăng ký bằng mật khẩu → **từ chối** (không tự gộp), vì chưa có email verification nên tự gộp mở lỗ hổng pre-hijacking. Chỉ chấp nhận khi Google trả `email_verified = true`.
- Giao phiên sau callback bằng **cookie `httpOnly`** (refresh token), không đặt token trên URL.

**Còn lại để đóng Task 12:**
- [ ] Viết ADR đầy đủ cho các quyết định ở trên (mô hình `oauth_accounts`, từ chối gộp email, refresh token qua cookie, link Google bằng cookie `oauth_link`, session-in-JWT với Postgres làm nguồn sự thật + Redis cache-aside thay cho blacklist `jti`).

**Cần giải quyết sau (Google OAuth):**
- [ ] **Email Google trùng email của một user khác** lúc Connect: hiện vẫn cho phép (Google đó luôn đăng nhập vào user đang kết nối, không bao giờ vào user kia). Quyết định giữ nguyên hay chặn bằng 409.
- [ ] **Race** hai request Connect cùng một `sub` (và hai callback lần đầu của cùng một người chạy đồng thời): một cái dính UNIQUE nên trả 500; bắt `23505` để trả `google_taken`, hoặc locking ở Stage 2.
- [ ] **Unlink Google**: phải chặn user chỉ có Google (không có mật khẩu) tự khoá mình ra ngoài.
- [ ] **Hiển thị Google đã liên kết** (email/tên) ở trang tài khoản: `oauth_accounts` chưa lưu email, cần thêm cột hoặc gọi lại Google.
- [ ] **UX cho `email_taken`**: hướng dẫn "đăng nhập bằng mật khẩu rồi Connect Google"; khi có email verification thì cân nhắc tự liên kết nếu cả hai bên đã xác minh.
- [ ] Test các trường hợp `email_taken`, idempotent, `google_taken`, `google_already_linked`.

**Đã xong:**
- [x] Tìm hiểu luồng Authorization Code và vai trò của `state` chống CSRF.
- [x] Quyết định mô hình lưu danh tính (bảng `oauth_accounts`) và chính sách email trùng (từ chối).
- [x] Migration `oauth_accounts`, nới `users.password`/`phone_number` thành nullable.
- [x] `GET /api/auth/google` (redirect + cookie `oauth_state`), `googleOAuthService` (`buildAuthUrl`, `exchangeCode`).
- [x] `GET /api/auth/google/callback`: kiểm tra `state`, đổi code, `authService.loginWithGoogle` (tạo user + oauth_account + refresh token trong 1 transaction), đặt cookie `refresh_token`, redirect về `FRONTEND_URL`.
- [x] `oauthAccountRepository`, `userRepository.createOAuthUser`, `cookie-parser`, `GET /api/auth/me`.
- [x] Migration chuẩn hoá `created_at`/`updated_at` (DEFAULT `now()`, thêm `created_at` cho 8 bảng còn thiếu).
- [x] `/refresh` và `/logout` nhận refresh token từ **body hoặc cookie** `refresh_token`; token từ cookie thì `/refresh` đặt lại cookie (rotation) và chỉ trả `accessToken` trong body.
- [x] `/logout` xoá cookie `refresh_token` (idempotent: không có token vẫn trả 200) và thu hồi session (access token cũ chết ngay).
- [x] Gom tuỳ chọn cookie vào `config/cookies.ts` (`refreshCookieOptions`, `clearRefreshCookieOptions`) dùng chung cho đặt/xoá cookie.
- [x] CORS: `cors({ origin: FRONTEND_URL, credentials: true })`.
- [x] `register` chạy trong `withTransaction` (tạo user + refresh token).
- [x] Sửa `method: 'Post'` → `'POST'` trong `googleOAuth.ts`.
- [x] Frontend: trang `LoginPage`, `HomePage`, `api.ts`.
- [x] `/login` và `/register` đặt refresh token vào cookie `httpOnly` (cùng `refreshCookieOptions` với Google) và **không** trả nó trong JSON; frontend bỏ `localStorage`, `/refresh` và `/logout` không gửi body (cookie tự đi), dọn khoá cũ `flashee.refreshToken` còn sót. Đã kiểm tra: đăng ký xong F5 vẫn đăng nhập, response không có `refreshToken`.
- [x] Kết nối Google vào tài khoản đang đăng nhập: `POST /api/auth/google/link` (`protect`) đặt cookie `oauth_state` + `oauth_link` (JWT `purpose`/`userId`/`state`, 10 phút) và trả URL Google; callback verify `oauth_link` rồi gọi `authService.linkGoogle` (idempotent; 409 nếu Google đã gắn user khác hoặc user đã có Google khác). Thêm `AppError.conflict`, `findByUserAndProvider`, cookie OAuth trong `config/cookies.ts`, nút "Connect Google" ở `HomePage`.
- [x] Redis: `backend/docker-compose.yml` (redis:7-alpine, AOF + volume), `config/redis.ts` (kết nối trước `app.listen`, `disableOfflineQueue`), dùng làm cache session (xem Task 3).
- [x] Google Cloud Console: redirect URI khớp `http://localhost:3000/api/auth/google/callback` và email đã nằm trong *Test users* (đã chứng minh bằng 2 bài test trình duyệt ngay bên dưới, đều qua được Google).
- [x] Test thật trên trình duyệt: `/api/auth/google` → đăng nhập Google → có cookie `refresh_token` → `/refresh` ra access token; email đã đăng ký mật khẩu bị từ chối; đăng nhập Google lần hai vào thẳng; user Google gọi `/login` bằng mật khẩu bị 401.
- [x] Test thật luồng kết nối: đăng nhập bằng mật khẩu → "Connect Google" → có dòng trong `oauth_accounts` → đăng xuất → "Continue with Google" vào đúng tài khoản cũ; kết nối lần hai không lỗi; Google đã gắn user khác bị `?link_error=`.
- [x] Test thật hướng session (xem checklist ở Task 3). Migration `drop-revoked-tokens` / `create-sessions` trên laptop: xem Task 13.
- [x] Cập nhật `dbdiagram.md`: thêm `sessions`, `refresh_tokens.session_id`, `created_at` cho 8 bảng thiếu và `DEFAULT now()` cho các bảng đã chuẩn hoá; không có `revoked_tokens` vì đã bỏ bảng này.
- [x] Dọn `sessions`: ban đầu `cleanupService` chạy bằng `setInterval` trong API, sau đó **tách thành job riêng chạy một lần** (`npm run job:cleanup`, có advisory lock, xem Task 14) và API không còn tự dọn. Job xoá session hết hạn hoặc đã revoke quá 7 ngày. **Chưa bật lịch**, chạy tay khi cần.
- [x] Lỗi của luồng Google đưa **mã lỗi** lên query string (`?link_error=`, `?error=`), không còn `err.message`: `AppError.withCode(...)` (`google_failed`, `email_taken`, `email_not_verified`, `google_taken`, `google_already_linked`; callback thêm `google_denied`, `invalid_state`), lỗi chưa gắn mã rơi về `google_failed`; frontend map mã sang câu hiển thị (`App.tsx`, `HomePage.tsx`).

**Các trường hợp Google OAuth (tham chiếu):**

Định danh là `sub` (cột `oauth_accounts.provider_user_id`), không phải email. `loginWithGoogle` kiểm tra theo thứ tự dưới đây; **liên kết chỉ xảy ra ở luồng "Connect Google"** (đã đăng nhập), "Continue with Google" **không** tự gộp tài khoản.

| Luồng | Tình huống | Kết quả (mã lỗi) |
|---|---|---|
| Continue with Google | Email Google chưa xác minh | Từ chối (`email_not_verified`) |
| | `sub` đã liên kết với một user | Đăng nhập vào user đó, bất kể email hiện tại |
| | `sub` mới, email đã có tài khoản | **Từ chối**, không tự gộp (`email_taken`); chống pre-hijacking vì chưa có email verification |
| | `sub` mới, email mới | Tạo user + `oauth_accounts` + session |
| | Người dùng huỷ / `state` sai | `google_denied` / `invalid_state` |
| Connect Google | `sub` chưa gắn ai, user chưa có Google | Tạo liên kết (không so email, email khác nhau vẫn được) |
| | `sub` đã gắn chính user này | Không làm gì, báo thành công (idempotent) |
| | `sub` đã gắn user khác | `google_taken` (409) |
| | User đã gắn một Google khác | `google_already_linked` (409) |
| | Cookie `oauth_link` sai / hết hạn, `state` không khớp | `invalid_state` |

**Ghi nhớ / để sau:**
- `readRefreshToken` vẫn nhận refresh token từ **body** (cho client không phải trình duyệt như Postman/mobile); có thể bỏ nhánh này để chỉ dùng cookie. Access token vẫn gửi bằng header `Authorization` (Stage 4: cân nhắc cookie-based session).
- Bảo mật trình duyệt: refresh token không còn ở `localStorage` (giảm rủi ro XSS đánh cắp token 30 ngày); CSRF được che bởi header Bearer (access token) + cookie `SameSite=Lax` (refresh/logout). Chưa có CSP và `helmet`. Khi làm review/bình luận phải tránh render HTML thô (stored XSS). Khi chuyển sang cookie-based session phải thêm bảo vệ CSRF (CSRF token hoặc kiểm tra `Origin`).
- Lưu tên/avatar Google vào `user_profiles` (Task 4); hiện chỉ dùng `name` cho `users.user_name`.
- Redis chết giữa lúc server chạy đã được xử lý: `disableOfflineQueue: true` + lỗi cache coi như miss, `protect` vẫn chạy qua Postgres (chậm hơn). Đã thử thật bằng `docker compose stop` (xem Task 3).
- Đổi mật khẩu/quên mật khẩu/email verification hoãn lại (đổi mật khẩu sẽ cần `sessionService.revokeAllByUser` để thu hồi mọi session và refresh token). Khi có email verification mới cân nhắc lại chính sách gộp tài khoản.

---

## EPIC 3: CATALOG & INVENTORY

### 5. Refactor Product - Variant & SKU Logic · 🟡

**Mục tiêu:** Chuẩn hóa luồng quản lý tồn kho và danh mục bán hàng.

**Còn lại:**
- [ ] Định nghĩa rõ kiến trúc: `product_variants` là sub-entity phụ thuộc trực tiếp vào `products`.
- [x] Đảm bảo `cart_items` trỏ đúng vào thực thể sản phẩm/biến thể có thể mua được (trỏ vào variant; chỉ thêm được variant và product đang bán).
- [ ] API ghi cho admin (`POST/PUT/DELETE`): làm ở bước 4 của lộ trình (sau giỏ hàng và checkout).

**Đã xong:**
- [x] Phân định phạm vi: **`Product ID`** public ra ngoài (khách xem, đặt hàng, đo doanh số); **`SKU`** là mã nội bộ quản lý kho cho từng biến thể (màu/size), che giấu với người dùng cuối. API đọc đã tuân theo.
- [x] So sánh offset với keyset bằng `EXPLAIN ANALYZE` (kết quả ở Roadmap bước 1): offset sâu chậm theo số dòng bị bỏ, keyset gần như không đổi.
- [x] Migration `add-catalog-constraints`: `products.is_active` và `product_variants.is_active` (soft delete / ẩn sản phẩm, mặc định `true`); `CHECK (price >= 0)` và `CHECK (stock_quantity >= 0)` trên `product_variants` (DB là chốt chặn cuối chống bán âm kho); `UNIQUE NULLS NOT DISTINCT (product_id, color, size)` chống trùng biến thể (kể cả khi `color`/`size` là NULL). Model `Product`/`ProductVariant` có thêm `is_active`.
- [x] Seed `004_products.sql` (idempotent: `WHERE NOT EXISTS` cho product, `ON CONFLICT (sku) DO NOTHING` cho variant).
- [x] API đọc công khai (route → controller → service → repository): `GET /api/product` (cursor pagination, `limit + 1` để biết `has_more`, không cần `count(*)`) và `GET /api/product/:id`; chỉ trả sản phẩm và variant `is_active`, **không lộ `sku` và số tồn kho thật** (chỉ `in_stock`); validate `limit`/`after`/uuid (`validation/productSchemas.ts`).
- [x] Frontend storefront: danh sách sản phẩm, trang chi tiết, nút "Show more" (chuyển sang `react-router`, URL dạng `/product/<id>`, `/account`).

---

## EPIC 4: SHOPPING CART & PERFORMANCE

### 6. Cart Caching Layer · ⬜

**Mục tiêu:** Giảm tải I/O ghi đĩa liên tục vào Database mỗi khi khách thêm/sửa món trong giỏ.

**Còn lại:**
- [ ] Thiết lập Redis hoặc cơ chế In-memory cache làm lớp đệm hứng thao tác giỏ hàng. (Hạ tầng Redis đã có: `backend/docker-compose.yml`, `config/redis.ts`.)
- [ ] Xây dựng cơ chế đồng bộ (Sync/Flush) dữ liệu từ Cache xuống bảng `carts` / `cart_items` trong PostgreSQL (khi sang màn hình Checkout hoặc sau một khoảng thời gian).
- [ ] Xử lý trường hợp Cache miss (đọc từ Database đẩy ngược lên Cache).

### 7. Review & Optimize Indexes · ⬜

**Mục tiêu:** Đảm bảo tốc độ truy vấn tối ưu và tránh lãng phí tài nguyên ghi.

**Còn lại:**
- [ ] Xóa các Single Index độc lập trên cột `price`.
- [ ] Rà soát lại Compound Index: Chỉ đánh trên các trường xuất hiện liên tục trong mệnh đề `WHERE` kết hợp `ORDER BY`.
- [ ] Ưu tiên Compound Unique Index cho các cặp dữ liệu chống trùng lặp (ví dụ: `cart_id` + `product_variant_id`).
- [ ] Áp dụng quy tắc Leftmost Prefix: Đặt trường có tần suất lọc cao nhất lên đầu tiên trong cụm index.

---

## EPIC 5: ORDERS, PAYMENTS & MARKETING

### 8. Create Transactions Table · ✅

**Mục tiêu:** Lưu vết đối soát tài chính chi tiết với các cổng thanh toán.

**Đã xong** (tên bảng là `payment_transactions`, tránh lẫn với database transaction):
- [x] Tạo bảng `transactions`: Chứa `id`, `payment_id`, `transaction_code`, `gateway_name`, `amount`, `status`, `raw_response`, `created_at`.
- [x] Lưu toàn bộ payload callback/webhook từ cổng thanh toán vào `raw_response` để phục vụ đối soát khi có tranh chấp.

### 9. Multi-level Reviews (Sub-comments) · ⬜

**Mục tiêu:** Mở rộng tương tác đánh giá giữa người mua và shop.

**Còn lại:**
- [ ] Thêm cột `parent_id` (tự trỏ vào `reviews.id`) vào bảng `reviews` để hỗ trợ shop trả lời bình luận.
- [ ] Giữ nguyên ràng buộc: Khách hàng chỉ được tạo 1 review gốc cho mỗi món hàng đã mua (`order_item_id`).

### 10. Campaign & Promotion Module · ⬜

**Mục tiêu:** Quản lý các chương trình khuyến mãi theo chiến dịch marketing.

**Còn lại:**
- [ ] Tạo bảng `campaigns` (Chiến dịch marketing: ngày bắt đầu, ngày kết thúc, ngân sách).
- [ ] Tạo bảng `promotions` / `vouchers` liên kết trực thuộc `campaign_id` để quản lý mã giảm giá theo từng đợt khuyến mãi.
- [ ] Áp mã ở trang `/checkout`: **server tính tiền, client chỉ gửi mã**; endpoint xem trước (ví dụ `POST /api/orders/preview`, không ghi DB) trả `subtotal` / `shipping_fee` / `discount` / `total`; checkout kiểm tra lại mã trong transaction (số lượt dùng cũng bị race như tồn kho). `orders.discount_amount` đã có sẵn.
