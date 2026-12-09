# Luyện thi trắc nghiệm (static website)

HTML + CSS + JavaScript thuần. Không backend, không database. Chạy được trên GitHub Pages.

## Cấu trúc
```
index.html
css/style.css
js/app.js
data/catalog.txt                      # danh mục đề: Môn | Chủ đề | Tên đề | file TXT | số phút
data/<mon>/<chu-de>/deXX.txt          # ngân hàng câu hỏi
.nojekyll
```

## Định dạng file đề (.txt)
- Mỗi câu cách nhau 1 dòng trống. Dòng đầu là câu hỏi, tiếp theo là các phương án `A.` `B.` `C.` `D.`.
- Phương án đúng có `*` ở đầu: `*B. Nội dung`. Mỗi câu đúng 1 dấu `*`.
- Dòng bắt đầu bằng `>` là giải thích (chỉ hiện khi xem lại sau khi nộp).
- Dòng bắt đầu bằng `#` là ghi chú, bị bỏ qua.
- Thêm đề mới: tạo file .txt rồi thêm 1 dòng vào `data/catalog.txt` (đường dẫn tương đối, không bắt đầu bằng `/`).

## Chạy thử
1. VS Code → cài tiện ích **Live Server** → chuột phải `index.html` → *Open with Live Server*.
   (Hoặc `python -m http.server 8000` trong thư mục dự án rồi mở http://localhost:8000.) Không mở bằng `file://`.

## Triển khai GitHub Pages
1. Tạo repository, đẩy toàn bộ nội dung thư mục này lên nhánh `main` (index.html nằm ở gốc repo).
2. Settings → Pages → Source: *Deploy from a branch* → Branch `main`, thư mục `/ (root)` → Save.
3. Sau 1–2 phút truy cập `https://username.github.io/repository-name/`.
4. Nếu đề không tải được: mở DevTools → Network, kiểm tra đường dẫn file TXT và chữ hoa/thường (GitHub Pages phân biệt hoa/thường).

## Giới hạn và bảo mật (đọc kỹ)
- Mọi file TXT, kể cả dấu `*` đáp án, được công khai trên GitHub Pages: ai cũng mở được bằng URL hoặc DevTools.
  Website tĩnh không thể giấu đáp án khỏi người dùng đã quyết tâm xem. Không dùng cho kỳ thi cần bảo mật hay tính công bằng cao.
- Ứng dụng chỉ giảm rủi ro ở mức giao diện: `*` không hiển thị, đáp án đúng tách riêng khỏi dữ liệu câu hỏi, không ghi vào sessionStorage/DOM, chỉ chấm khi nộp bài.
- Tài khoản/đăng nhập lưu trong localStorage của từng trình duyệt: không đồng bộ thiết bị, không bảo mật như máy chủ, người dùng có thể sửa hoặc xóa dữ liệu. Điểm số và lịch sử không đáng tin cậy để xét điểm chính thức.
- Xóa dữ liệu trình duyệt sẽ mất tài khoản và lịch sử.
