# ComputerHub MongoDB

Dự án dùng Node.js + Express + MongoDB Atlas + Mongoose. Không dùng SQL/SQLite/Docker.

## Vì sao đã tạo Model nhưng Atlas chưa thấy collection?

MongoDB tạo collection theo kiểu lazy. Việc khai báo Mongoose Model chỉ định nghĩa schema trong code; collection thường chỉ xuất hiện sau khi có thao tác ghi dữ liệu. Với `saveUninitialized: false`, collection `sessions` cũng chỉ phát sinh khi có session thật được lưu.

Dự án này có script `db:setup` để chủ động tạo toàn bộ collections ngay cả khi chúng đang trống.

## Collections

- users
- categories
- products
- addresses
- carts
- orders
- reviews
- discounts
- wishlists
- passwordresets
- sessions

## Cách chạy

1. Tạo `.env` từ `.env.example` và điền `MONGODB_URI`.
2. Cài thư viện:

   npm install

3. Tạo collections:

   npm run db:setup

4. Nếu muốn thêm dữ liệu mẫu:

   npm run db:seed

5. Chạy web:

   npm start

Sau `db:setup`, vào Atlas > Data Explorer và Refresh để thấy collections.
