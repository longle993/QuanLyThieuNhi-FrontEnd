# Web vận hành điểm danh trên QuanLyThieuNhi

Mở /checkin-ops trên Web CheckInApp. Trang này dùng tài khoản đã kích hoạt trong QuanLyThieuNhi, cookie Identity và quyền theo lớp.

## Chạy thử

- Chạy backend QuanLyThieuNhi, áp migration trên DB thử nghiệm và cấp các quyền được mô tả trong tài liệu backend.
- Chạy backend với launch profile http khi dùng cổng 5020. Mặc định Vite chuyển /api/checkin-ops đến http://127.0.0.1:5020. Dùng CHECKIN_OPS_API_URL để đổi địa chỉ backend. Biến API_URL vẫn dành cho các màn hình cũ.
- Trang mới và API phải cùng origin trên trình duyệt. Khi triển khai, cấu hình reverse proxy cho /api/checkin-ops/ đến dịch vụ QuanLyThieuNhi. Giữ chuyển tiếp các URL /api/ còn lại sang backend CheckInApp. Trang /checkin-ops đi qua SPA fallback index.html. Dùng HTTPS và chuyển đúng forwarded headers theo cấu hình triển khai.

## Sử dụng

Chọn năm học và lớp. Có thể thêm nhiều khung lịch trong tuần, tạo ngoại lệ và sinh buổi trong một khoảng ngày. Dùng mục Phân công và chuyển lớp để thay đổi theo ngày hiệu lực. Mở một buổi để xem roster, sửa điểm danh và xem nhật ký. Khi gặp 409, mở lại lịch hoặc người cần sửa để lấy phiên bản mới nhất.

## Báo cáo điểm danh

Sau khi được cấp quyền BUOI_DIEM_DANH:REPORT, chọn năm học để xem báo cáo. Có thể chọn thêm lớp, khoảng ngày và nhóm thiếu nhi hoặc giáo lý viên. Báo cáo chuyên cần hiển thị số buổi dự kiến, có mặt và vắng. Báo cáo giờ hiển thị lượt đi muộn hoặc về sớm, số phút và dấu đã chỉnh.

Dữ liệu lấy từ buổi đã kết thúc và danh sách của chính buổi đó. Khi chưa có giờ ra, cột giờ ra hiển thị trống và lượt đó không tính về sớm. Nếu đồng thời đi muộn và về sớm, cùng một lượt xuất hiện một lần.

## Dùng QuanLyThieuNhi cho trang gốc

Build Web với VITE_CHECKIN_BACKEND=quanlythieunhi để trang / mở màn hình QuanLyThieuNhi. /checkin-ops luôn là địa chỉ trực tiếp. Vite dùng CHECKIN_OPS_API_URL khi chạy dev hoặc preview. Proxy khi triển khai phải chuyển /api/checkin-ops/ sang QuanLyThieuNhi trên cùng origin.

Trang mới có danh mục cơ bản, mẫu Excel XML, tài khoản và vai trò, quét/in QR theo buổi, cùng báo cáo và lịch sử từng người. Kiểm tra các chức năng đang sử dụng trước khi đổi trang gốc tại môi trường chính thức.

Backend cần migration `AddCheckInDashboardLayouts` để lưu bố cục. Cấu hình `CheckInBranding__StateFile` bằng đường dẫn tuyệt đối trên vùng lưu trữ bền vững, ngoài web root, để quản trị viên thay tên và logo. Đặt `CheckInAvatars__Directory` trên vùng lưu trữ ảnh riêng, ngoài web root, để giữ ảnh qua các lần triển khai.
