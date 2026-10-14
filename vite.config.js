import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Gom trang theo nhóm vai trò (Admin / Organizer / Attendee / Vendor) thay vì mỗi
// trang một chunk, đúng đề xuất trong tracker. Suy ra từ tiền tố tên file theo quy
// ước đặt tên sẵn có của dự án; trang không theo quy ước thì khai báo tường minh.
// LandingPage và LoginPage cố ý KHÔNG có mặt: chúng được import tĩnh trong
// AppRouter, gom nhóm sẽ kéo cả nhóm vào bundle khởi động.
const ROLE_BY_PREFIX = {
  Attendee: 'role-attendee',
  Organizer: 'role-organizer',
  Vendor: 'role-vendor',
  Admin: 'role-admin',
};

const ROLE_EXPLICIT = {
  DashboardPage: 'role-admin',
  GlobalEventsPage: 'role-admin',
  BroadcastPage: 'role-admin',
  FeedbackPage: 'role-admin',
  SettingsPage: 'role-admin',
  GuestsPage: 'role-admin',
  UserManagementPage: 'role-admin',
  CreateEventPage: 'role-organizer',
  SignUpPage: 'role-public',
  EventsPage: 'role-public',
  EventDetailPage: 'role-public',
  InvitationAcceptPage: 'role-public',
  NotificationPage: 'role-shared',
  SupportPage: 'role-shared',
};

// Khớp theo đường dẫn package (không phải ID module) để bắt được cả các entry con
// như react-dom/client — dạng object trước đây bỏ sót react-dom.
const VENDOR_CHUNKS = [
  [/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/, 'vendor-react'],
  [/[\\/]node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/, 'vendor-motion'],
  // Thư viện chart BẮT BUỘC phải gán nhóm tường minh: nếu để mặc định, Rollup cho
  // chúng đi theo trang đã gán nhóm, và vì cả role-admin lẫn role-organizer đều dùng
  // nên nó dồn hết vào role-admin rồi bắt role-organizer import chéo sang — organizer
  // vào trang của mình sẽ tải luôn toàn bộ trang admin. Tách đôi để không chunk nào
  // vượt ngưỡng cảnh báo 500 kB.
  [/[\\/]node_modules[\\/](recharts|victory-vendor)[\\/]/, 'vendor-recharts'],
  [/[\\/]node_modules[\\/](chart\.js|react-chartjs-2)[\\/]/, 'vendor-chartjs'],
  // Thư viện node_modules mà ĐƯỜNG KHỞI ĐỘNG cần (main.jsx / AppRouter / layout /
  // LoginPage / LandingPage / shared-ui / app-core):
  //   - @react-oauth/google: GoogleOAuthProvider ở main.jsx + useGoogleLogin ở LoginPage
  //   - axios: lib/axios.js (nằm trong app-core)
  //   - lucide-react: icon dùng khắp nơi, kể cả navbar/landing
  //   - react-hot-toast (+ goober, phụ thuộc của nó): <Toaster> ở main.jsx
  // PHẢI đứng TRƯỚC luật bắt-tất-cả bên dưới, nếu không chúng rơi vào vendor-misc
  // chung với qrcode.react/dompurify (chỉ trang lazy dùng) → entry kéo cả vendor-misc
  // về lúc khởi động, đúng ~107 kB thừa đã đo được.
  [/[\\/]node_modules[\\/](@react-oauth[\\/]google|axios|lucide-react|react-hot-toast|goober)[\\/]/, 'vendor-startup'],
  // BẮT-TẤT-CẢ, phải đứng CUỐI để mọi luật cụ thể ở trên vẫn thắng. Thư viện
  // node_modules KHÔNG có luật tường minh sẽ bị Rollup gán mặc định vào chunk role
  // nào gọi nó trước, và mọi phía khác — kể cả entry — phải import ngược vào chunk
  // role đó. Đây đúng là sợi dây còn sót: @react-oauth/google được main.jsx +
  // LoginPage (đường entry) và SignUpPage (role-public) cùng dùng, không luật nào
  // phủ → rơi vào role-public → index.html preload cả role-public.
  // Sau khi đã tách vendor-startup, nhóm này CHỈ còn gói đường-lazy cần (hiện tại:
  // qrcode.react, dompurify) nên không chunk khởi động nào import nó.
  // CẢNH BÁO: thêm thư viện mới mà đường khởi động cần thì PHẢI khai vào
  // vendor-startup ở trên, đừng để nó rơi vào đây.
  [/[\\/]node_modules[\\/]/, 'vendor-misc'],
];

// Module dùng chung của ứng dụng (services / lib / constants / hooks / stores) BẮT BUỘC
// phải có nhóm riêng. Nếu để mặc định, Rollup nhét chúng vào chunk role gán nhóm đầu tiên
// rồi mọi nhóm khác phải import chéo sang đó, kéo cả nhóm đó theo:
//   - notificationService dùng bởi NotificationDropdown (nằm trên đường entry) và
//     NotificationPage → rơi vào role-shared → entry import role-shared, tải luôn
//     NotificationPage + SupportPage ngay lúc khởi động.
//   - financeService/eventService/dashboardService dùng bởi cả trang admin lẫn trang
//     organizer → rơi vào role-admin → organizer mở trang của mình là tải cả role-admin.
//   - stores/ (AuthContext, ThemeContext) dùng bởi main.jsx + mọi layout (đường entry)
//     VÀ mọi trang → rơi vào role-public → entry import role-public, tải luôn cả 4 trang
//     public ngay lúc khởi động.
// Tổng dung lượng nhóm này rất nhỏ (mỗi service ~0.3–2.7 kB) nên gộp một chunk là rẻ.
const APP_CORE = /[\\/]src[\\/](services|lib|constants|hooks|stores)[\\/]/;

// Chrome dùng chung (LandingNavbar / LandingFooter / StickyDemoButton / NotificationDropdown)
// BẮT BUỘC có nhóm riêng. LandingPage nằm trong entry và import LandingNavbar/Footer, mà
// EventsPage + EventDetailPage (nhóm role-public) cũng import chúng → để mặc định Rollup thả
// cả hai vào role-public, và entry phải kéo TRỌN role-public về ngay lúc khởi động chỉ để lấy
// thanh navbar. Tách nhóm này ra là cắt đúng sợi dây đó: role-public rời khỏi index.html.
// CẢNH BÁO: khớp CHỈ components/common. Nếu map cả src/components/**, thì SeatSelectionModal /
// OTPVerificationModal / ForgotPasswordModal cũng vào chunk dùng chung → bị preload ở khởi
// động dù mỗi cái chỉ một trang dùng, tức là tệ hơn hiện tại.
const SHARED_UI = /[\\/]src[\\/]components[\\/]common[\\/]/;

const chunkForModule = (id) => {
  for (const [pattern, name] of VENDOR_CHUNKS) {
    if (pattern.test(id)) return name;
  }

  if (APP_CORE.test(id)) return 'app-core';

  if (SHARED_UI.test(id)) return 'shared-ui';

  const page = id.match(/[\\/]src[\\/]pages[\\/]([^\\/]+)\.jsx$/);
  if (!page) return;

  const name = page[1];
  if (ROLE_EXPLICIT[name]) return ROLE_EXPLICIT[name];
  for (const prefix in ROLE_BY_PREFIX) {
    if (name.startsWith(prefix)) return ROLE_BY_PREFIX[prefix];
  }
  return;
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Vendor tách riêng để hash không đổi mỗi lần sửa code ứng dụng; trang gom
        // theo vai trò vì người dùng ở trong một vai trò nên tải một lần rồi thôi.
        manualChunks: chunkForModule,
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
})
