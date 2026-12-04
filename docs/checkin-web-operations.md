# Web vận hành điểm danh trên QuanLyThieuNhi

Mở /checkin-ops trên Web CheckInApp. Trang này dùng tài khoản đã kích hoạt trong QuanLyThieuNhi, cookie Identity và quyền theo lớp.

## Chạy thử

- Chạy backend QuanLyThieuNhi, áp migration trên DB thử nghiệm và cấp các quyền được mô tả trong tài liệu backend.
- Chạy backend với launch profile http khi dùng cổng 5020. Mặc định Vite chuyển /api/checkin-ops đến http://127.0.0.1:5020. Dùng CHECKIN_OPS_API_URL để đổi địa chỉ backend. Biến API_URL vẫn dành cho các màn hình cũ.
- Trang mới và API phải cùng origin trên trình duyệt. Khi triển khai, cấu hình reverse proxy cho /api/checkin-ops/ đến dịch vụ QuanLyThieuNhi. Giữ chuyển tiếp các URL /api/ còn lại sang backend CheckInApp. Trang /checkin-ops đi qua SPA fallback index.html. Dùng HTTPS và chuyển đúng forwarded headers theo cấu hình triển khai.

## Sử dụng

Chọn năm học và lớp. Có thể thêm nhiều khung lịch trong tuần, tạo ngoại lệ và sinh buổi trong một khoảng ngày. Dùng mục Phân công và chuyển lớp để thay đổi theo ngày hiệu lực. Mở một buổi để xem roster, sửa điểm danh và xem nhật ký. Khi gặp 409, mở lại lịch hoặc người cần sửa để lấy phiên bản mới nhất.
