# Báo cáo tiến độ đồ án ComputerHub
**Mốc báo cáo:** 18/12/2026  
**Đề tài:** Xây dựng website thương mại điện tử bán máy tính, linh kiện và phụ kiện.  
**Ngành:** Kỹ thuật phần mềm.

> Bản Markdown công khai được chuyển từ báo cáo tiến độ ngày 18/12/2026 để thuận tiện cho việc đọc và góp ý trên GitHub. Thông tin định danh sinh viên và hình ảnh minh chứng trong bản Word không được đăng kèm. Đây không phải báo cáo đồ án cuối kỳ; các kết quả sau đây phản ánh đợt kiểm thử được ghi nhận trong tài liệu gốc, không khẳng định toàn bộ thay đổi đã có trên nhánh main.

## 1. Kết quả đến ngày 18/12/2026

Bản thử nghiệm đã xử lý được một đơn thanh toán khi nhận hàng (COD), từ lúc khách chọn phiên bản sản phẩm đến khi quản trị viên xác nhận và chuyển đơn sang trạng thái đang giao. Các bài thử sử dụng dữ liệu riêng.

| Hạng mục | Kết quả và phạm vi kiểm tra |
| --- | --- |
| Mã nguồn | Đã đẩy mã lên GitHub. Mốc gần nhất ghi nhận trên nhánh main tại thời điểm báo cáo là `17f6e68`. Bản cập nhật trong báo cáo đang được kiểm tra riêng. |
| Cơ sở dữ liệu | Đã sao lưu dữ liệu từ Atlas và khôi phục trên máy cá nhân. Bản cục bộ chạy độc lập nên không hỗ trợ giao dịch nhiều tài liệu. |
| Đặt hàng | Đã kiểm tra tạo đơn, gửi lại yêu cầu, hủy đơn, hoàn kho, khôi phục lượt giảm giá và từ chối đơn khi khách dùng quá số điểm hiện có. |
| Thanh toán QR | Đã tạo kênh payOS. Trong thử nghiệm mô phỏng, hệ thống kiểm tra chữ ký, mã liên kết và số tiền trước khi ghi nhận thanh toán. |
| Tài khoản và giao hàng | Đã thử đăng nhập Google bằng phản hồi mô phỏng. Người giao có thể bật hoặc dừng chia sẻ vị trí. Chỉ khách sở hữu đơn xem được vị trí qua trang theo dõi. |

## 2. Phần cần xác minh tiếp

- Kiểm tra quyền đọc, ghi và tạo đơn trên cơ sở dữ liệu thử của Atlas.
- Sau khi có website HTTPS, kiểm tra webhook payOS, đăng nhập Google và định vị trên thiết bị thật.
- Tại mốc báo cáo chưa xác nhận giao dịch chuyển tiền thực tế hoặc triển khai công khai.

## 3. Minh chứng giao diện mua hàng

Báo cáo gốc ghi nhận ảnh chụp khi chạy bản thử bằng Chromium, sử dụng MongoDB ở chế độ replica set và sản phẩm mẫu AstraBook Pro 14.

- Hình 1: Phiên bản 16 GB có mã AB14-16, hai ảnh và tồn kho 3 sản phẩm.
- Hình 2: Khi chưa bật QR, khách vẫn có thể xác nhận đơn COD.
- Hình 3: Trang theo dõi ở chiều rộng 390 px.

*Các chú thích được giữ lại; hình ảnh chưa được bổ sung vào bản công khai này.*

## 4. Kiểm thử nghiệp vụ và theo dõi đơn

Máy chủ Node.js dùng Express để xử lý yêu cầu, EJS để dựng giao diện và Mongoose để làm việc với MongoDB. Theo đợt kiểm thử trong tài liệu gốc, khi khách đặt hàng, máy chủ kiểm tra lại giá và tồn kho, lưu thông tin từng mặt hàng tại thời điểm mua rồi xóa giỏ trong cùng giao dịch.

### Kết quả kiểm thử được ghi nhận

- 9 nhóm kiểm thử tự động đạt, gồm biên dịch 30 tệp EJS và kiểm tra cú pháp 58 tệp JavaScript.
- 92 phản hồi HTTP được kiểm tra trong các lượt thử tích hợp: 8 trên MongoDB độc lập và 84 trên replica set.

| Nhóm | Kết quả ghi nhận trong đợt thử |
| --- | --- |
| Tính nhất quán đơn hàng | Khi thiếu điểm, tồn kho và lượt giảm giá giữ nguyên. Khi gửi lại cùng mã yêu cầu, khách nhận đúng đơn đã tạo. |
| Quyền truy cập | Khách không thể hủy đơn bằng chức năng quản trị viên. Chỉ khách đã mua, thanh toán và nhận hàng được đánh giá sản phẩm. |
| Thông báo thanh toán | Webhook sai chữ ký hoặc sai số tiền không làm thay đổi trạng thái đơn. Thông báo hợp lệ gửi lặp chỉ ghi nhận một lần. |
| Vị trí giao hàng | Trình duyệt sử dụng tọa độ giả lập. Khi người giao bấm dừng, liên kết hết hiệu lực và khách không còn thấy vị trí sau lần cập nhật tiếp theo. |

## 5. Nội dung dự kiến trình bày

Chọn phiên bản, đối chiếu SKU và tồn kho, đặt COD rồi theo dõi đơn bằng tài khoản khách. Tiếp theo, dùng tài khoản quản trị để xác nhận giao hàng và minh họa tình huống hủy đơn hoặc nhận thông báo thanh toán lặp.

## 6. Góp ý

Quý thầy cô có thể [gửi nhận xét](https://github.com/phamkhue19112007-png/ComputerHub/discussions/1), [tạo Issue](https://github.com/phamkhue19112007-png/ComputerHub/issues) hoặc đề xuất sửa trực tiếp file Markdown bằng Pull Request.

[Quay lại trang giới thiệu đồ án](../../README.md)
