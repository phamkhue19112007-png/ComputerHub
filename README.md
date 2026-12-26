# ComputerHub

**Đồ án Công nghệ thông tin – Kỹ thuật phần mềm**  
Website thương mại điện tử kinh doanh máy tính, linh kiện và phụ kiện máy tính.

Repository này tập hợp mã nguồn, tài liệu đồ án và nhật ký thực tập để quý thầy cô tiện theo dõi, nhận xét và đề xuất chỉnh sửa.

## Truy cập nhanh

| Nội dung | Đường dẫn |
| --- | --- |
| Website demo | [computerhub-final-project.vercel.app](https://computerhub-final-project.vercel.app) |
| Mã nguồn giao diện | [client/](./client/) |
| Mã nguồn máy chủ | [server/](./server/) |
| Báo cáo tiến độ đồ án (18/12/2026) | [Đọc báo cáo](./docs/bao-cao/Bao-cao-tien-do-2026-12-18.md) |
| Nhật ký thực tập | [Đọc nhật ký](./docs/thuc-tap/Nhat-ky-thuc-tap.md) |
| Góp ý, nhận xét, đánh giá | [Discussions](https://github.com/phamkhue19112007-png/ComputerHub/discussions/1) |
| Báo lỗi hoặc yêu cầu chỉnh sửa | [Issues](https://github.com/phamkhue19112007-png/ComputerHub/issues) |
| Đề xuất thay đổi mã nguồn, tài liệu | [Pull Requests](https://github.com/phamkhue19112007-png/ComputerHub/pulls) |

> Tài liệu hiện có là báo cáo tiến độ và nhật ký đang hoàn thiện; chưa phải báo cáo đồ án và báo cáo thực tập cuối kỳ. Các bản Markdown dùng để góp ý công khai, không thay thế tài liệu chính thức theo mẫu của trường. Liên kết demo được cung cấp để truy cập; trạng thái chạy thực tế cần kiểm tra ở thời điểm sử dụng.

## Giới thiệu đề tài

ComputerHub hướng tới việc xây dựng hệ thống mua bán linh kiện và phụ kiện máy tính, kết nối luồng nghiệp vụ khách hàng, quản trị viên và cơ sở dữ liệu.

Phạm vi chức năng của đồ án:

- Đăng ký, đăng nhập và quản lý thông tin tài khoản.
- Danh mục, tìm kiếm, hiển thị sản phẩm và biến thể sản phẩm.
- Giỏ hàng, đặt hàng, thanh toán, theo dõi đơn hàng.
- Danh sách yêu thích, đánh giá sản phẩm và mã giảm giá.
- Quản trị sản phẩm, đơn hàng, người dùng, khuyến mãi và thống kê.

Xem [báo cáo tiến độ](./docs/bao-cao/Bao-cao-tien-do-2026-12-18.md) để biết phạm vi kiểm thử đã ghi nhận và những phần cần xác minh tiếp.

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Giao diện | EJS, JavaScript, HTML, CSS |
| Máy chủ | Node.js, Express |
| Cơ sở dữ liệu | MongoDB, Mongoose |
| Giao tiếp thời gian thực | Socket.IO |
| Tích hợp thanh toán | payOS |

## Cấu trúc repository

```text
ComputerHub/
├── client/                     # Giao diện
├── server/                     # Backend và mô hình dữ liệu
├── docs/
│   ├── bao-cao/                # Tài liệu đồ án
│   │   └── Bao-cao-tien-do-2026-12-18.md
│   └── thuc-tap/               # Tài liệu thực tập
│       └── Nhat-ky-thuc-tap.md
├── .gitignore
└── README.md
```

## Hướng dẫn chạy thử cục bộ

Yêu cầu cài đặt Node.js, npm và MongoDB (cục bộ hoặc Atlas).

```bash
git clone https://github.com/phamkhue19112007-png/ComputerHub.git
cd ComputerHub/server
npm install
```

Tạo file `.env` từ [server/.env.example](./server/.env.example), cấu hình kết nối MongoDB thử nghiệm và các thông số môi trường phù hợp. Ví dụ, trên Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Sau khi cấu hình xong:

```bash
npm start
```

Nếu sử dụng cổng mặc định 3000, truy cập [http://localhost:3000](http://localhost:3000). Các lệnh có sẵn có thể xem trong [server/package.json](./server/package.json). Tùy môi trường, cần chuẩn bị cơ sở dữ liệu và dữ liệu thử phù hợp trước khi kiểm tra chức năng.

**Không đưa lên GitHub:** file `.env`, thông tin đăng nhập cơ sở dữ liệu, khóa thanh toán, khóa phiên/JWT và dữ liệu khách hàng thật.

## Cách gửi nhận xét, đánh giá

Repository đang ở chế độ Public. Quý thầy cô có thể xem nội dung không cần được mời vào repository; để gửi góp ý hoặc đề xuất chỉnh sửa cần đăng nhập GitHub.

1. **Nhận xét chung:** bình luận tại [bài thảo luận của đồ án](https://github.com/phamkhue19112007-png/ComputerHub/discussions/1).
2. **Lỗi hoặc yêu cầu bổ sung:** tạo [Issue](https://github.com/phamkhue19112007-png/ComputerHub/issues/new), nêu nội dung, đường dẫn file liên quan và đề xuất.
3. **Đề xuất sửa trực tiếp:** mở file mã nguồn hoặc tài liệu Markdown, chọn chỉnh sửa (biểu tượng bút chì), tạo fork nếu cần và gửi Pull Request. Chủ repository xem xét trước khi hợp nhất vào nhánh main.

Em mong nhận được ý kiến góp ý của quý thầy cô về mã nguồn, mô hình dữ liệu, nghiệp vụ, tài liệu và nội dung thực tập để tiếp tục hoàn thiện đồ án.

Xin chân thành cảm ơn!
