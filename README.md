# Ứng dụng Trắc nghiệm Nghiệp vụ Ngoại thương & Xuất nhập khẩu (8 Bộ Đề Cố Định)

Dự án web trắc nghiệm tĩnh (HTML / CSS / JS thuần) phủ **100% ngân hàng 200 câu hỏi** học phần **Nghiệp vụ ngoại thương và xuất nhập khẩu hàng hóa (Mã HP: 0164124329)**, chia thành **8 bộ đề cố định** (mỗi đề 40 câu có đủ tất cả 6 chương).

## Cấu trúc thư mục

```text
trac-nghiem-nvnt-xnk/
├── index.html          # Giao diện chính của ứng dụng
├── style.css           # Định dạng giao diện responsive & khung dữ liệu tình huống
├── data.js             # Dữ liệu 200 câu hỏi, dữ liệu tình huống & 8 bộ đề cố định
├── firebase-config.js  # Cấu hình Firebase Auth & Firestore (tùy chọn)
├── app.js              # Logic làm bài, tính điểm, chữa bài & đồng bộ tách biệt tài khoản
└── README.md           # Hướng dẫn triển khai GitHub Pages & Database
```

## Bước 1: Đẩy code lên GitHub và bật GitHub Pages

1. Tạo một Repository mới trên GitHub (ví dụ: `trac-nghiem-nvnt-xnk`, chế độ **Public**).
2. Tải toàn bộ 6 tệp bên trong thư mục `trac-nghiem-nvnt-xnk/` lên thư mục gốc nhánh `main` của repository.
3. Trên GitHub, vào **Settings → Pages**:
   - Tại mục **Source**, chọn `Deploy from a branch`.
   - Tại mục **Branch**, chọn `main` và thư mục `/ (root)` → bấm **Save**.
4. Chờ khoảng 1 phút, GitHub sẽ cấp đường dẫn trang web dạng:
   `https://<ten-tai-khoan>.github.io/trac-nghiem-nvnt-xnk/`

## Bước 2: Kích hoạt Đăng nhập Google & Lưu Database đám mây (Tùy chọn)

1. Truy cập [Firebase Console](https://console.firebase.google.com/) và chọn/tạo dự án.
2. Vào **Authentication → Sign-in method** → bật nhà cung cấp **Google**.
3. Chuyển sang tab **Authentication → Settings → Authorized domains** → thêm tên miền `<ten-tai-khoan>.github.io`.
4. Vào **Firestore Database → Rules** → dán quy tắc bảo mật sau và nhấn **Publish**:
   ```javascript
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /nvnt_xnk_users/{userId} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```
5. Dán thông tin `firebaseConfig` vào tệp `firebase-config.js` và commit lên GitHub.
