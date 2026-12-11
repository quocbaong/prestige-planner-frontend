import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import LandingNavbar from '@/components/common/LandingNavbar';
import LandingFooter from '@/components/common/LandingFooter';
import dashboardPreview from '@/assets/lading_page.png';

const ecosystemRoles = [
  {
    role: 'Nhà tổ chức (Organizer)',
    summary: 'Điều phối toàn bộ vòng đời sự kiện từ khâu lên kế hoạch, mở bán vé, thuê đối tác đến vận hành tại chỗ và tổng kết tài chính.',
    capabilities: [
      'Khởi tạo sự kiện thủ công hoặc dùng Trợ lý AI để tự động đề xuất cấu trúc, mô tả và hạng vé.',
      'Quản lý đa dạng hình thức tổ chức: sự kiện Trực tiếp, Trực tuyến hoặc Kết hợp (Hybrid).',
      'Xây dựng lịch trình phiên thảo luận, diễn giả, khung giờ chi tiết và quản lý nguồn tri thức AI.',
      'Đăng nhu cầu tìm kiếm trên Chợ dịch vụ, so sánh báo giá từ nhiều Nhà cung cấp và chốt đơn.',
      'Soát vé QR thời gian thực tại cửa vào, theo dõi tỷ lệ tham dự và danh sách khách tham gia.',
      'Kiểm soát dòng tiền, doanh thu bán vé, chi phí thuê dịch vụ, lịch sử giao dịch và yêu cầu rút tiền.',
    ],
  },
  {
    role: 'Đối tác dịch vụ (Vendor)',
    summary: 'Kết nối trực tiếp với các nhà tổ chức sự kiện thông qua danh mục dịch vụ minh bạch, quy trình báo giá chuẩn hóa và đối soát rõ ràng.',
    capabilities: [
      'Tạo và quản lý các gói dịch vụ chuyên môn (âm thanh, ánh sáng, địa điểm, MC, truyền thông, tiệc...).',
      'Tiếp nhận bài đăng tìm kiếm từ Nhà tổ chức và gửi đề xuất báo giá chi tiết kèm phương án triển khai.',
      'Trao đổi trực tiếp với Nhà tổ chức qua hệ thống nhắn tin thời gian thực (Socket.IO) để thống nhất hạng mục.',
      'Theo dõi trạng thái đơn đặt dịch vụ theo từng giai đoạn từ xác nhận, thanh toán đến hoàn tất bàn giao.',
      'Xem báo cáo doanh thu, thống kê hiệu suất dịch vụ và quản lý tài chính minh bạch trên dashboard riêng.',
    ],
  },
  {
    role: 'Khách tham gia (Attendee)',
    summary: 'Khám phá sự kiện phù hợp, mua vé trực tuyến an toàn và sử dụng vé điện tử QR xuyên suốt trên Web lẫn Mobile.',
    capabilities: [
      'Tìm kiếm và lọc sự kiện công khai theo danh mục, thời gian, hình thức tổ chức và mức giá.',
      'Đặt vé nhanh chóng, chọn số lượng hoặc vị trí phù hợp và thanh toán trực tuyến qua PayOS / VietQR.',
      'Nhận vé điện tử kèm mã QR cá nhân ngay sau khi giao dịch được xác nhận, hỗ trợ cả liên kết xem vé khách mời.',
      'Tham gia phòng chờ ảo (Virtual Waiting Room) đối với các sự kiện trực tuyến hoặc kết hợp.',
      'Lưu sự kiện yêu thích, theo dõi lịch sử đơn hàng và gửi đánh giá chất lượng sau khi sự kiện kết thúc.',
    ],
  },
];

const systemModules = [
  {
    title: 'Trợ lý AI lập kế hoạch & Kho tri thức',
    desc: 'Kết hợp Google Gemini, OpenAI và DeepSeek để tự động phác thảo nội dung sự kiện, gợi ý hạng vé, lịch trình, hỗ trợ trả lời câu hỏi dựa trên nguồn tri thức riêng của sự kiện và tạo báo cáo phân tích.',
  },
  {
    title: 'Quản lý Sự kiện, Hạng vé & Lịch trình',
    desc: 'Thiết lập đầy đủ thông tin sự kiện, thời gian, địa điểm, nhiều loại vé với số lượng và giá bán linh hoạt, cùng timeline từng phiên hoạt động theo thời gian thực.',
  },
  {
    title: 'Chợ dịch vụ & Đấu thầu Nhà cung cấp',
    desc: 'Không gian kết nối cung – cầu giữa Nhà tổ chức và Vendor. Hỗ trợ đăng yêu cầu tìm dịch vụ, nhận nhiều báo giá cạnh tranh, chọn thầu và xử lý tranh chấp đơn hàng.',
  },
  {
    title: 'Thanh toán tự động PayOS & VietQR',
    desc: 'Tích hợp cổng thanh toán PayOS và mã QR chuyển khoản VietQR chuẩn ngân hàng, tự động đối soát trạng thái thanh toán cho cả đơn mua vé lẫn đơn đặt dịch vụ.',
  },
  {
    title: 'Soát vé QR & Phòng chờ ảo',
    desc: 'Check-in người tham dự bằng camera quét mã QR tốc độ cao, chống trùng lặp vé và cập nhật số liệu tham gia tức thì; hỗ trợ phòng chờ trực tuyến cho sự kiện online.',
  },
  {
    title: 'Quản lý Tài chính & Đối soát doanh thu',
    desc: 'Theo dõi tổng doanh thu bán vé, chi phí thuê đối tác, lịch sử từng giao dịch theo từng sự kiện và hỗ trợ quy trình gửi yêu cầu rút tiền minh bạch.',
  },
  {
    title: 'Nhắn tin & Thông báo thời gian thực',
    desc: 'Hệ thống chat trực tiếp giữa Nhà tổ chức, Đối tác dịch vụ và Khách tham gia qua Socket.IO kèm thông báo tức thì khi có báo giá mới, thanh toán hoặc thay đổi lịch trình.',
  },
  {
    title: 'Đồng bộ đa nền tảng Web & Mobile',
    desc: 'Cổng Web tối ưu cho quản trị chi tiết, thống kê và thiết lập sự kiện; ứng dụng Mobile giúp khách mang vé QR tiện lợi và ban tổ chức check-in linh hoạt tại hiện trường.',
  },
];

const workflowStages = [
  {
    step: 'Bước 01',
    title: 'Lên kế hoạch & Cấu hình',
    desc: 'Nhà tổ chức tạo sự kiện mới (thủ công hoặc bằng AI), thiết lập thông tin, hạng vé, lịch trình và nguồn tri thức hỗ trợ người tham dự.',
  },
  {
    step: 'Bước 02',
    title: 'Công bố, Bán vé & Kết nối đối tác',
    desc: 'Sự kiện được xuất bản công khai để Khách tham gia đặt vé qua PayOS/VietQR; đồng thời Nhà tổ chức tìm kiếm và chốt dịch vụ từ Vendor trên Chợ dịch vụ.',
  },
  {
    step: 'Bước 03',
    title: 'Vận hành & Check-in thời gian thực',
    desc: 'Kiểm soát danh sách người tham dự, quét mã QR check-in tại cửa vào hoặc điều phối phòng chờ ảo và trao đổi liên tục với đối tác.',
  },
  {
    step: 'Bước 04',
    title: 'Tổng kết, Báo cáo & Đối soát',
    desc: 'Hệ thống tổng hợp số liệu tham dự, đánh giá từ khách mời, báo cáo tài chính chi tiết và hỗ trợ đối soát thanh toán sau sự kiện.',
  },
];

const techPartners = [
  {
    name: 'PayOS & VietQR',
    role: 'Thanh toán & Đối soát',
    desc: 'Xử lý thanh toán trực tuyến và chuyển khoản QR tức thì cho đơn mua vé sự kiện cũng như đơn đặt dịch vụ đối tác.',
  },
  {
    name: 'Google',
    role: 'Xác thực & Mô hình AI',
    desc: 'Cung cấp đăng nhập một chạm Google OAuth an toàn và mô hình AI hỗ trợ tạo nội dung, gợi ý lịch trình sự kiện.',
  },
  {
    name: 'OpenAI',
    role: 'Trí tuệ nhân tạo',
    desc: 'Phân tích ngữ cảnh, sinh mô tả sự kiện chuyên nghiệp, cấu trúc hạng vé và hỗ trợ tóm tắt báo cáo hiệu quả.',
  },
  {
    name: 'DeepSeek',
    role: 'Phân tích & Tối ưu',
    desc: 'Tăng cường khả năng xử lý dữ liệu vận hành, phân tích hành vi đăng ký và đề xuất tối ưu ngân sách sự kiện.',
  },
];

const AboutPage = () => {
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <LandingNavbar />

      <main className="flex-1 pt-28 md:pt-32 pb-20">
        {/* Editorial Intro */}
        <section className="max-w-5xl mx-auto px-6 md:px-10">
          <div className="max-w-3xl space-y-5 pb-10">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-50 border border-red-200/70">
              <span className="text-[11px] font-headline font-bold uppercase tracking-[0.14em] text-[#e4322a]">
                Về chúng tôi · Prestige Planner
              </span>
            </div>
            <h1 className="text-3xl md:text-5xl font-headline font-black text-slate-900 tracking-tight leading-[1.18]">
              Nền tảng số hóa toàn bộ quy trình tổ chức sự kiện chuyên nghiệp
            </h1>
            <p className="text-base md:text-lg text-slate-600 font-body leading-relaxed">
              Prestige Planner là hệ thống quản trị sự kiện hợp nhất dành cho Nhà tổ chức, Đối tác dịch vụ và Khách tham gia — tích hợp AI lập kế hoạch, chợ dịch vụ minh bạch, thanh toán PayOS/VietQR và soát vé QR thời gian thực trên cả Web lẫn Mobile.
            </p>
          </div>

          <div className="border-y border-slate-200 py-8">
            <img
              src={dashboardPreview}
              alt="Giao diện hệ thống Prestige Planner"
              className="w-full h-auto rounded-2xl border border-slate-200/80 object-cover"
            />
          </div>
        </section>

        {/* 01: Bài toán & Giải pháp */}
        <section className="max-w-5xl mx-auto px-6 md:px-10 py-14 border-b border-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-4 space-y-2">
              <p className="text-xs font-headline font-bold uppercase tracking-widest text-slate-400">01</p>
              <h2 className="text-2xl font-headline font-bold text-slate-900 leading-snug">
                Bài toán & Sứ mệnh hệ thống
              </h2>
            </div>
            <div className="md:col-span-8 space-y-4 text-slate-600 text-[15px] leading-relaxed font-body">
              <p>
                Tổ chức một sự kiện chuyên nghiệp thường đòi hỏi phối hợp nhiều công cụ rời rạc: bảng tính quản lý ngân sách, nhóm chat tìm nhà cung cấp, nền tảng bán vé riêng, công cụ gửi form và danh sách điểm danh thủ công. Sự phân mảnh này dễ dẫn tới thất lạc thông tin, sai sót dữ liệu khách mời, chậm đối soát tài chính và khó kiểm soát tiến độ giữa các bên.
              </p>
              <p>
                <strong className="text-slate-900">Prestige Planner</strong> được thiết kế để hợp nhất toàn bộ vòng đời sự kiện vào một nền tảng duy nhất. Nhà tổ chức có thể khởi tạo sự kiện nhanh với AI, tìm kiếm và ký kết dịch vụ trực tiếp với Vendor uy tín, phát hành vé trực tuyến tự động qua PayOS/VietQR, soát vé QR ngay tại hiện trường và theo dõi báo cáo doanh thu theo thời gian thực.
              </p>
              <p>
                Với kiến trúc phân quyền rõ ràng cho từng vai trò — từ Nhà tổ chức, Đối tác dịch vụ đến Khách tham gia và Quản trị viên — hệ thống giúp giảm thiểu thao tác thủ công, tăng tính minh bạch tài chính và nâng cao trải nghiệm ở mọi điểm chạm.
              </p>
            </div>
          </div>
        </section>

        {/* 02: 3 Vai trò trong hệ sinh thái */}
        <section className="max-w-5xl mx-auto px-6 md:px-10 py-14 border-b border-slate-200">
          <div className="mb-10 space-y-2">
            <p className="text-xs font-headline font-bold uppercase tracking-widest text-slate-400">02</p>
            <h2 className="text-2xl md:text-3xl font-headline font-bold text-slate-900">
              Ba vai trò trong cùng hệ sinh thái
            </h2>
          </div>

          <div className="divide-y divide-slate-200">
            {ecosystemRoles.map((item) => (
              <div key={item.role} className="py-8 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-5 space-y-2">
                  <h3 className="text-lg font-headline font-bold text-slate-900">{item.role}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed font-body">{item.summary}</p>
                </div>
                <ul className="md:col-span-7 space-y-2 text-sm text-slate-700 font-body list-disc pl-5">
                  {item.capabilities.map((cap) => (
                    <li key={cap}>{cap}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* 03: Các phân hệ chức năng */}
        <section className="max-w-5xl mx-auto px-6 md:px-10 py-14 border-b border-slate-200">
          <div className="mb-10 space-y-2">
            <p className="text-xs font-headline font-bold uppercase tracking-widest text-slate-400">03</p>
            <h2 className="text-2xl md:text-3xl font-headline font-bold text-slate-900">
              Các phân hệ chức năng cốt lõi
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
            {systemModules.map((mod) => (
              <div key={mod.title} className="space-y-1.5">
                <h3 className="text-base font-headline font-bold text-slate-900">{mod.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed font-body">{mod.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 04: Quy trình vận hành 4 giai đoạn */}
        <section className="max-w-5xl mx-auto px-6 md:px-10 py-14 border-b border-slate-200">
          <div className="mb-10 space-y-2">
            <p className="text-xs font-headline font-bold uppercase tracking-widest text-slate-400">04</p>
            <h2 className="text-2xl md:text-3xl font-headline font-bold text-slate-900">
              Quy trình vận hành chuẩn trên nền tảng
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
            {workflowStages.map((stage) => (
              <div key={stage.step} className="space-y-1.5">
                <p className="text-xs font-headline font-bold uppercase tracking-wider text-[#e4322a]">{stage.step}</p>
                <h3 className="text-base font-headline font-bold text-slate-900">{stage.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed font-body">{stage.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 05: Công nghệ & Đối tác tích hợp */}
        <section className="max-w-5xl mx-auto px-6 md:px-10 py-14 border-b border-slate-200">
          <div className="mb-10 space-y-2">
            <p className="text-xs font-headline font-bold uppercase tracking-widest text-slate-400">05</p>
            <h2 className="text-2xl md:text-3xl font-headline font-bold text-slate-900">
              Công nghệ và đối tác tích hợp
            </h2>
          </div>

          <div className="divide-y divide-slate-200">
            {techPartners.map((partner) => (
              <div key={partner.name} className="py-5 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6 items-baseline">
                <div className="md:col-span-3 font-headline font-bold text-slate-900 text-base">
                  {partner.name}
                </div>
                <div className="md:col-span-3 text-xs font-bold uppercase tracking-wider text-[#e4322a]">
                  {partner.role}
                </div>
                <div className="md:col-span-6 text-sm text-slate-600 font-body leading-relaxed">
                  {partner.desc}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Simple Footer CTA */}
        <section className="max-w-5xl mx-auto px-6 md:px-10 pt-14">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1">
              <h2 className="text-xl font-headline font-bold text-slate-900">
                Sẵn sàng trải nghiệm Prestige Planner?
              </h2>
              <p className="text-sm text-slate-600 font-body">
                Đăng ký tài khoản miễn phí hoặc khám phá các sự kiện đang mở bán ngay hôm nay.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="inline-flex items-center gap-2 bg-[#e4322a] hover:bg-[#cc2d26] text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer"
              >
                Bắt đầu ngay
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/events')}
                className="inline-flex items-center gap-2 border border-slate-300 hover:border-slate-400 text-slate-800 px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer"
              >
                Khám phá sự kiện
              </button>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
};

export default AboutPage;
