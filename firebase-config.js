// =========================================================================
// CẤU HÌNH DATABASE & ĐĂNG NHẬP ĐÁM MÂY (FIREBASE AUTH + CLOUD FIRESTORE)
// =========================================================================
// Hướng dẫn thiết lập miễn phí (~2 phút):
// 1. Truy cập https://console.firebase.google.com/ -> chọn dự án (hoặc tạo dự án mới).
// 2. Vào Build -> Authentication -> Sign-in method -> Bật "Google".
//    * Vào Authentication -> Settings -> Authorized domains -> thêm domain GitHub Pages
//      của bạn (ví dụ: songhy2511.github.io).
// 3. Vào Build -> Firestore Database -> tab Rules -> dán quy tắc bảo mật sau và bấm Publish:
//      rules_version = '2';
//      service cloud.firestore {
//        match /databases/{database}/documents {
//          match /nvnt_xnk_users/{userId} {
//            allow read, write: if request.auth != null && request.auth.uid == userId;
//          }
//        }
//      }
// 4. Vào Project Settings -> General -> Your apps -> Web (</>) -> sao chép firebaseConfig
//    và dán đè vào bên dưới:

window.FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};
