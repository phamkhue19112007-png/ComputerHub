# ComputerHub Frontend — MongoDB Atlas Ready

Đây là gói **giao diện בלבד** tách từ ComputerHub V5.

## Có gì trong gói này?

- `views/`: toàn bộ giao diện EJS cho customer + admin.
- `public/css/app.css`: toàn bộ style, responsive, light/dark mode.
- `public/js/app.js`: cart UI, checkout UI, theme, gallery, responsive nav và realtime hook.
- `public/images/`: ảnh sản phẩm demo.

## Cố ý KHÔNG có

- SQLite / `better-sqlite3`
- `src/db.js`
- `src/seed.js`
- `src/server.js` cũ
- Docker / Nginx / Redis / Mailpit
- database cũ

Gói này được chuẩn bị để ghép vào **một backend mới hoàn toàn** dùng Express + Mongoose + MongoDB Atlas.

## Kiến trúc đúng

Browser -> Express routes/controllers -> Mongoose -> MongoDB Atlas

**Không đặt `MONGODB_URI` trong JavaScript ở `public/`.** URI chỉ nằm trong `.env` ở backend.

## Hai dòng cần có trong backend Express mới

```js
app.set('view engine', 'ejs');
app.use(express.static('public'));
```

## Quy ước dữ liệu cho MongoDB

Frontend dùng `id` dạng **string**. Khi lấy document MongoDB, controller nên chuyển `_id` thành string `id` trước khi render, ví dụ:

```js
const toView = doc => ({ ...doc, id: String(doc._id) });
```

Với nested documents như variants/addresses/reviews cũng nên cung cấp `id` dạng string.

Các phần cart trong `app.js` đã được chỉnh để không ép `variant_id` thành Number, nên Mongo ObjectId dạng string dùng được.

## Route contract chính mà giao diện đang gọi

### Customer
- `GET /`
- `GET /products`
- `GET /products/:slug`
- `GET /cart`
- `GET /checkout`
- `GET /login`
- `GET /register`
- `GET /profile`
- `GET /forgot-password`
- `GET /orders/:orderNumber`
- `POST /logout`
- `POST /products/:id/reviews`
- `POST /profile/password`
- `POST /profile/addresses`
- `POST /profile/addresses/:id/default`
- `POST /profile/addresses/:id/delete`
- `POST /api/discount`
- `POST /api/checkout`

### Admin
- `GET /admin`
- `GET /admin/analytics`
- `GET /admin/products`
- `GET /admin/users`
- `GET /admin/orders`
- `GET /admin/orders/:id`
- `GET /admin/discounts`
- Các form POST CRUD tương ứng đã có sẵn trong `views/admin/`.

## Dữ liệu frontend thường cần

Product card:

```js
{
  id: 'mongo-object-id-as-string',
  slug: 'nova-gaming-16',
  name: '...',
  brand: '...',
  category_name: '...',
  category_slug: '...',
  short_description: '...',
  base_price: 10000000,
  image: '/images/products/example.svg',
  rating: 4.8,
  review_count: 12,
  sold_count: 80,
  is_new: true
}
```

Product detail bổ sung:

```js
{
  images: [{ url: '...' }, { url: '...' }, { url: '...' }],
  variants: [
    { id: 'mongo-object-id-as-string', name: '16GB / 512GB', sku: 'SKU001', price: 10000000, stock: 10 }
  ]
}
```

## Gợi ý ghép project mới

Copy nguyên hai thư mục:

```text
views/
public/
```

sang project Express + Mongoose mới. Sau đó viết models/controllers/routes mới để trả đúng dữ liệu cho các EJS này.

Không cần mang bất kỳ database/backend cũ nào từ V5 sang.
