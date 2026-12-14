import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import LandingNavbar from '@/components/common/LandingNavbar';
import LandingFooter from '@/components/common/LandingFooter';

const corePrinciples = [
  {
    tag: 'Nguyên tắc 01',
    title: 'Minh bạch quyền lợi mọi vai trò',
    desc: 'Mọi quy định về quyền hạn và trách nhiệm của Khách tham gia, Nhà tổ chức và Đối tác dịch vụ đều được nêu rõ ràng để quá trình hợp tác và tổ chức sự kiện luôn công bằng, suôn sẻ.',
  },
  {
    tag: 'Nguyên tắc 02',
    title: 'Vé sự kiện & dịch vụ đúng cam kết',
    desc: 'Thông tin sự kiện, hạng vé điện tử và đơn đặt dịch vụ đều được xác nhận trực tiếp trên nền tảng, giúp các bên yên tâm thực hiện đúng chất lượng, số lượng và tiến độ đã thống nhất.',
  },
  {
    tag: 'Nguyên tắc 03',
    title: 'Giao dịch rõ ràng, xử lý công bằng',
    desc: 'Mọi khoản thanh toán, doanh thu và đối soát đều được ghi nhận minh bạch theo từng đơn hàng. Khi phát sinh sự cố, các bên luôn có cơ sở đối chiếu rõ ràng để giải quyết thỏa đáng.',
  },
];

const termsSections = [
  {
    id: 'acceptance',
    num: '01',
    tocTitle: 'Chấp nhận & Đối tượng áp dụng',
    title: 'Chấp nhận điều khoản & Đối tượng áp dụng',
    items: [
      {
        text: 'Khi truy cập, đăng ký tài khoản hoặc sử dụng bất kỳ tính năng nào trên Prestige Planner (Web hoặc Mobile), bạn xác nhận đã đọc, hiểu và đồng ý tuân thủ các Điều khoản sử dụng này.',
      },
      {
        text: 'Nếu bạn đăng ký nhân danh một doanh nghiệp, tổ chức hoặc đơn vị sự kiện, bạn cam kết có đủ thẩm quyền đại diện để ràng buộc tổ chức đó với các điều khoản tại đây.',
      },
    ],
  },
  {
    id: 'accounts',
    num: '02',
    tocTitle: 'Tài khoản & Bảo mật truy cập',
    title: 'Tài khoản, xác thực & Bảo mật truy cập',
    items: [
      {
        label: 'Thông tin chính xác',
        text: 'Người dùng cần cung cấp thông tin trung thực khi tạo tài khoản và tự chịu trách nhiệm bảo vệ mật khẩu cũng như mọi hoạt động phát sinh từ tài khoản của mình.',
      },
      {
        label: 'Sử dụng đúng mục đích',
        text: 'Không được sử dụng tài khoản để mạo danh cá nhân/tổ chức khác, phát tán nội dung vi phạm pháp luật hoặc gây ảnh hưởng đến hoạt động ổn định của nền tảng.',
      },
      {
        label: 'Quyền tạm khóa tài khoản',
        text: 'Prestige Planner có quyền tạm khóa hoặc chấm dứt quyền truy cập đối với tài khoản có dấu hiệu gian lận hoặc vi phạm nghiêm trọng quy định sử dụng.',
      },
    ],
  },
  {
    id: 'organizer',
    num: '03',
    tocTitle: 'Quyền & nghĩa vụ Nhà tổ chức',
    title: 'Quyền và nghĩa vụ của Nhà tổ chức (Organizer)',
    items: [
      {
        label: 'Tính chính xác của sự kiện',
        text: 'Nhà tổ chức chịu hoàn toàn trách nhiệm về tính chính xác, hợp pháp của thông tin sự kiện (tên, thời gian, địa điểm, giá vé, số lượng vé, lịch trình và nội dung chương trình).',
      },
      {
        label: 'Kiểm duyệt nội dung AI',
        text: 'Khi sử dụng Trợ lý AI để tạo hoặc gợi ý nội dung sự kiện, Nhà tổ chức có trách nhiệm rà soát và phê duyệt nội dung trước khi công bố chính thức.',
      },
      {
        label: 'Cam kết với khách & đối tác',
        text: 'Nhà tổ chức có nghĩa vụ thực hiện đúng cam kết với người tham dự đã mua vé và thanh toán đầy đủ cho các dịch vụ đã xác nhận nghiệm thu với Đối tác dịch vụ.',
      },
    ],
  },
  {
    id: 'vendor',
    num: '04',
    tocTitle: 'Quyền & nghĩa vụ Đối tác dịch vụ',
    title: 'Quyền và nghĩa vụ của Đối tác dịch vụ (Vendor)',
    items: [
      {
        label: 'Thông tin dịch vụ trung thực',
        text: 'Đối tác dịch vụ phải mô tả trung thực phạm vi gói dịch vụ, đơn giá, điều kiện thực hiện và năng lực cung ứng khi đăng tải trên Chợ dịch vụ hoặc gửi báo giá.',
      },
      {
        label: 'Thực hiện đúng thỏa thuận',
        text: 'Khi báo giá được Nhà tổ chức chấp nhận và đơn đặt dịch vụ được xác nhận, Đối tác có trách nhiệm bàn giao dịch vụ đúng chất lượng và tiến độ đã thỏa thuận.',
      },
    ],
  },
  {
    id: 'attendee',
    num: '05',
    tocTitle: 'Khách tham gia & Vé điện tử QR',
    title: 'Quy định dành cho Khách tham gia & Vé điện tử QR',
    items: [
      {
        label: 'Kiểm tra trước khi đặt vé',
        text: 'Khách tham gia có trách nhiệm kiểm tra kỹ thông tin sự kiện, thời gian, địa điểm và loại vé trước khi xác nhận thanh toán.',
      },
      {
        label: 'Bảo quản mã vé QR cá nhân',
        text: 'Mỗi vé điện tử kèm mã QR được cấp cho đơn hàng thành công chỉ có giá trị sử dụng theo đúng quy định check-in của sự kiện; người dùng không tự ý sao chép hoặc chia sẻ công khai mã QR cá nhân.',
      },
    ],
  },
  {
    id: 'payments',
    num: '06',
    tocTitle: 'Thanh toán, đối soát & Tranh chấp',
    title: 'Thanh toán, đối soát tài chính & Tranh chấp',
    layout: 'grid',
    items: [
      {
        label: 'Thanh toán trực tuyến',
        text: 'Các giao dịch mua vé và đặt dịch vụ được thực hiện qua PayOS và VietQR theo đúng số tiền hiển thị tại bước xác nhận.',
      },
      {
        label: 'Ghi nhận & đối soát',
        text: 'Doanh thu bán vé và thanh toán dịch vụ được cập nhật rõ ràng trong mục Tài chính và tuân theo quy trình kiểm duyệt khi rút tiền.',
      },
      {
        label: 'Giải quyết tranh chấp',
        text: 'Khi phát sinh vấn đề về dịch vụ hoặc đơn hàng, các bên có thể gửi yêu cầu tranh chấp để đối chiếu chứng từ và xử lý công bằng.',
      },
    ],
  },
  {
    id: 'ip',
    num: '07',
    tocTitle: 'Sở hữu trí tuệ & Sửa đổi',
    title: 'Sở hữu trí tuệ, giới hạn trách nhiệm & Sửa đổi',
    items: [
      {
        label: 'Quyền sở hữu nền tảng',
        text: 'Toàn bộ giao diện, thiết kế, thương hiệu Prestige Planner và tài liệu liên quan thuộc quyền sở hữu của đơn vị phát triển nền tảng.',
      },
      {
        label: 'Giới hạn trách nhiệm',
        text: 'Prestige Planner không chịu trách nhiệm đối với các sự kiện bất khả kháng hoặc thiệt hại gián tiếp phát sinh từ lỗi kết nối mạng của người dùng hay việc thay đổi nội dung ngoài hệ thống từ bên thứ ba.',
      },
      {
        label: 'Cập nhật điều khoản',
        text: 'Chúng tôi có thể cập nhật Điều khoản sử dụng theo từng giai đoạn phát triển sản phẩm; phiên bản mới có hiệu lực kể từ thời điểm được công bố trên trang này.',
      },
    ],
  },
];

const TermsOfServicePage = () => {
  const [activeId, setActiveId] = useState(termsSections[0].id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 150;
      let current = termsSections[0].id;
      for (const sec of termsSections) {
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
                  Quy định sử dụng · Prestige Planner
                </span>
              </div>

              <h1 className="text-3xl md:text-5xl font-headline font-black text-slate-900 tracking-tight leading-[1.15]">
                Điều khoản sử dụng
              </h1>

              <p className="text-base md:text-lg text-slate-600 font-body leading-relaxed">
                Tài liệu này quy định rõ ràng quyền lợi, trách nhiệm và quy tắc phối hợp giữa Khách tham gia, Nhà tổ chức và Đối tác dịch vụ khi sử dụng nền tảng Prestige Planner trên cả Web lẫn ứng dụng Mobile — hướng tới một môi trường tổ chức sự kiện chuyên nghiệp, minh bạch và đáng tin cậy.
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

            {/* Editorial Core Principles Strip */}
            <div className="border-t border-slate-200/90 pt-8 mt-10 grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-0 md:divide-x md:divide-slate-200">
              {corePrinciples.map((item) => (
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
                <nav className="space-y-1" aria-label="Mục lục điều khoản sử dụng">
                  {termsSections.map((sec) => {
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
                        <span className="leading-snug">{sec.tocTitle}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </aside>

            {/* Clauses Content */}
            <div className="lg:col-span-8 space-y-6">
              {termsSections.map((section) => (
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

export default TermsOfServicePage;
