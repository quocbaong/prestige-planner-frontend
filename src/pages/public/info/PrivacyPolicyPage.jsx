import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import LandingNavbar from '@/components/common/LandingNavbar';
import LandingFooter from '@/components/common/LandingFooter';

const trustHighlights = [
  {
    tag: 'Cam kết 01',
    title: 'Không bán thông tin, không làm phiền',
    desc: 'Thông tin cá nhân của bạn chỉ được dùng để phục vụ việc tham gia và tổ chức sự kiện. Prestige Planner tuyệt đối không mua bán, chia sẻ dữ liệu của bạn cho bên quảng cáo hay làm phiền bằng tin nhắn rác.',
  },
  {
    tag: 'Cam kết 02',
    title: 'Bảo vệ tài khoản & đúng người đúng việc',
    desc: 'Mọi thông tin đăng nhập và dữ liệu riêng tư luôn được bảo vệ an toàn trên cả Web lẫn ứng dụng. Người lạ không thể xem thông tin của bạn — chỉ những bên liên quan trực tiếp đến sự kiện mới thấy đúng phần cần thiết.',
  },
  {
    tag: 'Cam kết 03',
    title: 'Thanh toán nhanh, không lộ thông tin ngân hàng',
    desc: 'Mọi giao dịch mua vé và đặt dịch vụ đều đi qua cổng thanh toán ngân hàng uy tín (PayOS & VietQR). Hệ thống chỉ ghi nhận kết quả để xuất vé ngay cho bạn và hoàn toàn không lưu số thẻ hay mật khẩu ngân hàng.',
  },
];

const sections = [
  {
    id: 'scope',
    num: '01',
    title: 'Phạm vi áp dụng',
    items: [
      {
        text: 'Chính sách bảo mật này giải thích cách Prestige Planner thu thập, sử dụng, lưu trữ và bảo vệ dữ liệu cá nhân khi bạn truy cập website, sử dụng ứng dụng di động hoặc tham gia các dịch vụ trên nền tảng.',
      },
      {
        text: 'Chính sách áp dụng cho tất cả nhóm người dùng gồm Khách tham gia sự kiện (Attendee), Nhà tổ chức sự kiện (Organizer), Đối tác cung cấp dịch vụ (Vendor) và khách truy cập công khai.',
      },
    ],
  },
  {
    id: 'collect',
    num: '02',
    title: 'Thông tin chúng tôi thu thập',
    items: [
      {
        label: 'Thông tin định danh & tài khoản',
        text: 'Họ tên, địa chỉ email, số điện thoại, ảnh đại diện, thông tin đăng nhập Google OAuth (nếu bạn chọn đăng nhập qua Google) và vai trò hoạt động trên hệ thống.',
      },
      {
        label: 'Thông tin hồ sơ nghiệp vụ',
        text: 'Tên đơn vị tổ chức, mô tả dịch vụ của Vendor, báo giá đề xuất, thông tin tài khoản nhận thanh toán/đối soát khi thực hiện rút tiền.',
      },
      {
        label: 'Thông tin đơn hàng & vé sự kiện',
        text: 'Loại vé đã đặt, số lượng, mã vé QR, trạng thái check-in, lịch sử giao dịch và mã tham chiếu thanh toán qua PayOS / VietQR (hệ thống không lưu trực tiếp số thẻ hoặc mật khẩu ngân hàng của bạn).',
      },
      {
        label: 'Dữ liệu tương tác & kỹ thuật',
        text: 'Nội dung trao đổi qua tính năng chat, phản hồi/đánh giá sự kiện, địa chỉ IP, loại trình duyệt, thiết bị và nhật ký hoạt động nhằm duy trì ổn định và bảo mật dịch vụ.',
      },
    ],
  },
  {
    id: 'purpose',
    num: '03',
    title: 'Mục đích sử dụng dữ liệu',
    items: [
      {
        text: 'Khởi tạo và xác thực tài khoản, phân quyền truy cập đúng không gian làm việc theo từng vai trò.',
      },
      {
        text: 'Xử lý đơn đăng ký vé, phát hành mã QR check-in, kết nối đơn đặt dịch vụ giữa Nhà tổ chức và Vendor, cũng như đối soát tài chính.',
      },
      {
        text: 'Vận hành các tính năng thông minh như gợi ý lập kế hoạch sự kiện bằng AI, gửi thông báo thay đổi lịch trình hoặc cập nhật trạng thái đơn hàng.',
      },
      {
        text: 'Phát hiện hành vi bất thường, ngăn chặn gian lận vé, bảo vệ an toàn hệ thống và giải quyết tranh chấp phát sinh.',
      },
    ],
  },
  {
    id: 'sharing',
    num: '04',
    title: 'Chia sẻ dữ liệu với các bên liên quan',
    items: [
      {
        label: 'Giữa Khách tham gia và Nhà tổ chức',
        text: 'Khi bạn đăng ký vé, thông tin cần thiết (họ tên, email, hạng vé, trạng thái check-in) được cung cấp cho Nhà tổ chức sự kiện để phục vụ đón tiếp và kiểm soát ra vào.',
      },
      {
        label: 'Giữa Nhà tổ chức và Đối tác dịch vụ',
        text: 'Thông tin yêu cầu dịch vụ, báo giá và nội dung trao đổi trong phiên chat được hiển thị cho hai bên tham gia giao dịch.',
      },
      {
        label: 'Với đối tác kỹ thuật & thanh toán',
        text: 'Dữ liệu giao dịch cần thiết được chuyển an toàn qua cổng PayOS/VietQR để xử lý thanh toán, hoặc tới nhà cung cấp AI (Google, OpenAI, DeepSeek) đối với nội dung bạn chủ động nhập vào trợ lý AI.',
      },
    ],
  },
  {
    id: 'security',
    num: '05',
    title: 'Bảo mật và an toàn thông tin',
    layout: 'grid',
    items: [
      {
        label: 'Bảo vệ mọi kết nối',
        text: 'Mọi thông tin bạn nhập trên website và ứng dụng di động đều được bảo vệ an toàn trên đường truyền, ngăn chặn việc bị nghe lén hay đánh cắp dữ liệu.',
      },
      {
        label: 'An toàn cho tài khoản',
        text: 'Mật khẩu của bạn được bảo mật ngay cả với đội ngũ vận hành hệ thống; phiên đăng nhập được kiểm soát chặt chẽ giúp ngăn ngừa truy cập trái phép.',
      },
      {
        label: 'Đúng vai trò, đúng quyền xem',
        text: 'Dữ liệu của Khách tham gia, Nhà tổ chức và Đối tác được tách biệt rõ ràng — mỗi người chỉ xem và thao tác đúng phần thuộc phạm vi sự kiện của mình.',
      },
    ],
  },
  {
    id: 'retention',
    num: '06',
    title: 'Thời hạn lưu trữ dữ liệu',
    items: [
      {
        label: 'Dữ liệu tài khoản',
        text: 'Được lưu trữ trong suốt thời gian tài khoản còn hoạt động để đảm bảo trải nghiệm liên tục trên cả Web và Mobile.',
      },
      {
        label: 'Giao dịch & đối soát',
        text: 'Thông tin giao dịch vé, hóa đơn và lịch sử đối soát dịch vụ được lưu giữ theo thời hạn cần thiết để phục vụ kiểm tra, giải quyết khiếu nại và tuân thủ quy định kế toán – pháp luật.',
      },
    ],
  },
  {
    id: 'rights',
    num: '07',
    title: 'Quyền của người dùng',
    items: [
      {
        text: 'Truy cập, kiểm tra và tự cập nhật thông tin cá nhân bất kỳ lúc nào trong mục Hồ sơ cá nhân và Cài đặt tài khoản.',
      },
      {
        text: 'Kiểm soát việc hiển thị thông báo và từ chối cung cấp thông tin không bắt buộc.',
      },
      {
        text: 'Yêu cầu hỗ trợ kiểm tra, chỉnh sửa hoặc xóa dữ liệu tài khoản khi ngừng sử dụng nền tảng thông qua kênh quản trị của Prestige Planner.',
      },
    ],
  },
];

const PrivacyPolicyPage = () => {
  const [activeId, setActiveId] = useState(sections[0].id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 150;
      let current = sections[0].id;
      for (const sec of sections) {
        const el = document.getElementById(sec.id);
        if (el && el.offsetTop <= scrollPosition) {
          current = sec.id;
        }
      }
      setActiveId(current);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToClause = (id) => {
    setActiveId(id);
    const el = document.getElementById(id);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 108;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <LandingNavbar />

      <main className="flex-1 pt-24 md:pt-28 pb-24">
        {/* Hero Header */}
        <section className="border-b border-slate-200/80 bg-gradient-to-b from-slate-50/90 via-slate-50/40 to-white">
          <div className="max-w-6xl mx-auto px-6 md:px-10 pt-8 pb-12 md:pt-12 md:pb-14">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-50 border border-red-200/70">
                <span className="text-[11px] font-headline font-bold uppercase tracking-[0.14em] text-[#e4322a]">
                  Pháp lý & Bảo mật · Prestige Planner
                </span>
              </div>

              <h1 className="text-3xl md:text-5xl font-headline font-black text-slate-900 tracking-tight leading-[1.15]">
                Chính sách bảo mật
              </h1>

              <p className="text-base md:text-lg text-slate-600 font-body leading-relaxed">
                Tại Prestige Planner, quyền riêng tư và an toàn dữ liệu là nền tảng của mọi trải nghiệm tổ chức sự kiện. Tài liệu này trình bày minh bạch cách chúng tôi thu thập, sử dụng, lưu trữ và bảo vệ thông tin cá nhân của Khách tham gia, Nhà tổ chức và Đối tác dịch vụ khi sử dụng các tính năng lập kế hoạch AI, bán vé QR, chợ dịch vụ và đối soát thanh toán trên cả Web lẫn ứng dụng Mobile.
              </p>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-500">
                <span>
                  Cập nhật lần cuối: <strong className="text-slate-800">Tháng 12, 2026</strong>
                </span>
                <span className="hidden sm:inline text-slate-300">•</span>
                <span>
                  Phạm vi: <strong className="text-slate-800">Web & Mobile App</strong>
                </span>
                <span className="hidden sm:inline text-slate-300">•</span>
                <span>
                  Gồm: <strong className="text-slate-800">7 điều khoản chính</strong>
                </span>
              </div>
            </div>

            {/* Editorial Trust Highlights Strip */}
            <div className="border-t border-slate-200/90 pt-8 mt-10 grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-0 md:divide-x md:divide-slate-200">
              {trustHighlights.map((item) => (
                <div
                  key={item.title}
                  className="md:px-7 first:md:pl-0 last:md:pr-0 space-y-2"
                >
                  <p className="text-xs md:text-sm font-headline font-bold uppercase tracking-[0.12em] text-[#e4322a]">
                    {item.tag}
                  </p>
                  <h2 className="text-lg md:text-xl font-headline font-bold text-slate-900 leading-snug">
                    {item.title}
                  </h2>
                  <p className="text-[15px] md:text-base text-slate-600 font-body leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Main 2-Column Document */}
        <section className="max-w-6xl mx-auto px-6 md:px-10 pt-12 md:pt-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Sticky Table of Contents */}
            <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-4">
              <div className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-4">
                <p className="text-[11px] font-headline font-bold uppercase tracking-[0.14em] text-slate-400 px-2.5 mb-3">
                  Mục lục điều khoản
                </p>
                <nav className="space-y-1" aria-label="Mục lục chính sách bảo mật">
                  {sections.map((sec) => {
                    const isActive = activeId === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => scrollToClause(sec.id)}
                        className={`w-full text-left px-2.5 py-2.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-2.5 cursor-pointer ${
                          isActive
                            ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/90'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                        }`}
                      >
                        <span
                          className={`text-xs font-headline font-bold tabular-nums shrink-0 ${
                            isActive ? 'text-[#e4322a]' : 'text-slate-400'
                          }`}
                        >
                          {sec.num}
                        </span>
                        <span className="leading-snug">{sec.title}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </aside>

            {/* Clauses Content */}
            <div className="lg:col-span-8 space-y-6">
              {sections.map((section) => (
                  <article
                    key={section.id}
                    id={section.id}
                    className="rounded-2xl border border-slate-200/85 bg-white p-6 md:p-8 scroll-mt-28 transition-colors hover:border-slate-300/90"
                  >
                    <div className="flex items-center gap-3.5 pb-5 mb-5 border-b border-slate-100">
                      <div className="shrink-0 w-10 h-10 rounded-[10px] bg-slate-100/90 text-slate-800 font-headline font-bold text-sm tabular-nums flex items-center justify-center">
                        {section.num}
                      </div>
                      <h2 className="text-xl md:text-2xl font-headline font-bold text-slate-900 leading-snug">
                        {section.title}
                      </h2>
                    </div>

                    {section.layout === 'grid' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        {section.items.map((item) => (
                          <div
                            key={item.label}
                            className="rounded-[10px] bg-slate-50/90 border border-slate-200/70 p-4 space-y-1.5"
                          >
                            <h3 className="text-sm font-headline font-bold text-slate-900">
                              {item.label}
                            </h3>
                            <p className="text-xs text-slate-600 font-body leading-relaxed">
                              {item.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <ul className="space-y-4">
                        {section.items.map((item) => (
                          <li
                            key={item.label || item.text}
                            className="flex items-start gap-2.5 text-[15px] text-slate-600 leading-relaxed font-body"
                          >
                            <ChevronRight className="w-4 h-4 text-[#e4322a] shrink-0 mt-1.5" />
                            <div>
                              {item.label && (
                                <strong className="text-slate-900 font-semibold">
                                  {item.label}:{' '}
                                </strong>
                              )}
                              <span>{item.text}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
};

export default PrivacyPolicyPage;
