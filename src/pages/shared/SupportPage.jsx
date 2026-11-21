import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/stores/useAuth';
import { feedbackService } from '@/services/attendee/feedbackService';
import {
  HelpCircle,
  BookOpen,
  MessageSquare,
  PhoneCall,
  Search,
  ChevronDown,
  Send,
  AlertCircle,
  DollarSign,
  Sparkles,
  UserCheck,
  ArrowRight,
  Store,
  ShieldCheck,
  CalendarCheck,
  CheckCircle2,
  Clock
} from 'lucide-react';

const SupportPage = () => {
  const { user } = useAuth();
  const location = useLocation();

  // Xác định role dựa trên URL path trước, sau đó fallback theo user role trong auth context
  const pathRole = location.pathname.startsWith('/admin')
    ? 'ADMIN'
    : location.pathname.startsWith('/organizer')
    ? 'ORGANIZER'
    : location.pathname.startsWith('/vendor')
    ? 'VENDOR'
    : location.pathname.startsWith('/attendee')
    ? 'ATTENDEE'
    : null;

  const role = pathRole || user?.role || 'ATTENDEE';

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFaq, setActiveFaq] = useState(null);

  // Support ticket form states
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [userTickets, setUserTickets] = useState([]);
  const supportTicketCreationSupported = true;

  const loadUserTickets = () => {
    try {
      const all = JSON.parse(localStorage.getItem('prestige_platform_feedbacks') || '[]');
      setUserTickets(all);
    } catch {
      setUserTickets([]);
    }
  };

  useEffect(() => {
    loadUserTickets();
    window.addEventListener('storage', loadUserTickets);
    window.addEventListener('notification_state_changed', loadUserTickets);
    return () => {
      window.removeEventListener('storage', loadUserTickets);
      window.removeEventListener('notification_state_changed', loadUserTickets);
    };
  }, []);

  const roleDisplayName = role === 'ADMIN'
    ? 'Quản trị viên'
    : role === 'ORGANIZER'
    ? 'Nhà tổ chức'
    : role === 'VENDOR'
    ? 'Nhà cung cấp dịch vụ (Vendor)'
    : 'Khách tham gia sự kiện';

  // Chat assistant state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { sender: 'bot', text: `Xin chào! Tôi là trợ lý hỗ trợ – câu hỏi thường gặp. Bạn cần hỗ trợ gì về vai trò ${role === 'ADMIN' ? 'Quản trị viên' : role === 'ORGANIZER' ? 'Nhà tổ chức' : 'Người tham gia'} của mình?` }
  ]);

  // Calculator state for Organizer
  const [calcTickets, setCalcTickets] = useState('100');
  const [calcPrice, setCalcPrice] = useState('200000');
  const [calcCommission, setCalcCommission] = useState('15');

  // Calculator state for Vendor
  const [vendorContractValue, setVendorContractValue] = useState('15000000');
  const [vendorDepositRate, setVendorDepositRate] = useState('40');
  const [vendorFeeRate, setVendorFeeRate] = useState('5');

  // Dynamic FAQs based on Role (Đầy đủ cả 4 role: ADMIN, ORGANIZER, VENDOR, ATTENDEE)
  const faqs = {
    ADMIN: [
      {
        q: "Làm thế nào để duyệt hàng loạt sự kiện?",
        a: "Truy cập mục 'Sự kiện' từ thanh menu bên trái, tích chọn các sự kiện ở chế độ 'Chờ phê duyệt' và nhấn nút 'Phê duyệt hàng loạt' ở thanh thao tác phía trên."
      },
      {
        q: "Làm thế nào để xuất báo cáo tài chính định kỳ?",
        a: "Vào mục 'Báo cáo' -> Chọn mốc thời gian (Tháng/Năm) và nhấn 'Xuất báo cáo'. File CSV mã hóa UTF-8 sẽ tự động được tải xuống thiết bị của bạn."
      },
      {
        q: "Cấu hình cổng thanh toán Stripe ở đâu?",
        a: "Nhấp vào nút biểu tượng răng cưa 'Cài đặt' ở góc trên bên phải, chọn tab 'API & Tích hợp' và nhập đầy đủ Publishable Key và Secret Key của tài khoản Stripe doanh nghiệp."
      },
      {
        q: "Sao lưu cơ sở dữ liệu hệ thống như thế nào?",
        a: "Trong phần 'Cài đặt' -> tab 'Sao lưu & Khôi phục', nhấp vào 'Bắt đầu xuất dữ liệu ngay'. Hệ thống sẽ tự động tạo file dump SQL và tải về máy tính an toàn."
      }
    ],
    ORGANIZER: [
      {
        q: "Phí hoa hồng nền tảng được tính như thế nào?",
        a: "Phí hoa hồng nền tảng được tính dựa trên tỷ lệ % (mặc định 15%) trừ trực tiếp trên tổng doanh số bán vé thực tế của từng sự kiện trước khi đối soát thanh toán."
      },
      {
        q: "Làm cách nào để yêu cầu rút tiền doanh thu sự kiện?",
        a: "Vào mục 'Tài chính' bên menu trái, chọn sự kiện cần quyết toán và gửi yêu cầu rút tiền. Đội ngũ Admin sẽ kiểm duyệt và chuyển khoản trong vòng 24h-48h làm việc."
      },
      {
        q: "Tôi có thể tự tạo mã giảm giá (voucher) cho khách hàng không?",
        a: "Có, khi tạo hoặc chỉnh sửa sự kiện, bạn có thể thêm cấu hình vé Khuyến mãi hoặc tạo các chương trình ưu đãi Early Bird trực tiếp trên hệ thống."
      },
      {
        q: "Làm thế nào để kiểm tra danh sách và check-in khách mời?",
        a: "Truy cập mục 'Người tham gia' trên Sidebar để xem toàn bộ danh sách khách đăng ký, hoặc sử dụng công cụ quét mã QR trên ứng dụng di động để check-in tức thì tại quầy sự kiện."
      }
    ],
    VENDOR: [
      {
        q: "Làm thế nào để đăng tải dịch vụ hoặc thiết bị mới lên sàn?",
        a: "Truy cập mục 'Dịch vụ' từ thanh menu bên trái, nhấn nút '+ Thêm dịch vụ mới', nhập đầy đủ tên gói dịch vụ, giá tiền, hình ảnh minh họa chất lượng cao và chọn đúng danh mục ngành hàng."
      },
      {
        q: "Quy trình tiếp nhận và xử lý đơn đặt hàng (Booking) từ Nhà tổ chức?",
        a: "Khi Ban tổ chức sự kiện gửi yêu cầu hợp tác, đơn hàng sẽ hiển thị tại mục 'Đơn hàng' ở trạng thái 'Chờ xác nhận'. Bạn có thể xem yêu cầu, trao đổi chi tiết kỹ thuật qua Chat và bấm 'Xác nhận đơn' hoặc 'Từ chối'."
      },
      {
        q: "Chính sách thanh toán tiền đặt cọc và quyết toán hợp đồng dịch vụ?",
        a: "Sau khi đơn hàng được xác nhận, tiền cọc từ Nhà tổ chức (thường là 30% - 50%) được giữ an toàn trên sàn và giải ngân vào tài khoản ngân hàng của bạn trong 24h. Khoản thanh toán còn lại sẽ được quyết toán sau khi sự kiện nghiệm thu thành công."
      },
      {
        q: "Làm cách nào để tăng thứ hạng hiển thị và nhận nhiều đơn booking hơn?",
        a: "Hoàn thiện 100% hồ sơ doanh nghiệp tại trang 'Cài đặt', duy trì tỷ lệ phản hồi tin nhắn nhanh, cập nhật hình ảnh dự án thực tế sắc nét và khuyến khích các Organizer đánh giá 5 sao sau khi hoàn thành sự kiện."
      }
    ],
    ATTENDEE: [
      {
        q: "Làm sao để tôi nhận được vé sau khi thanh toán thành công?",
        a: "Sau khi giao dịch thành công, vé kèm mã QR check-in độc quyền sẽ lập tức xuất hiện tại mục 'Vé & Đăng ký' trong tài khoản của bạn, đồng thời một email xác nhận cũng sẽ được gửi tới hộp thư cá nhân."
      },
      {
        q: "Chính sách hoàn tiền vé khi sự kiện bị hủy hoặc thay đổi lịch?",
        a: "Trong trường hợp sự kiện bị hủy hoặc dời lịch bởi Nhà tổ chức, bạn sẽ được hoàn tiền 100%. Tiền sẽ được hoàn trả tự động về thẻ/tài khoản thanh toán ban đầu của bạn trong vòng 3-5 ngày làm việc."
      },
      {
        q: "Làm thế nào để check-in vào cửa sự kiện?",
        a: "Bạn chỉ cần mở mục 'Check-in QR' trên app di động hoặc xuất trình mã QR đính kèm trong email vé cho nhân viên kiểm soát tại quầy đón tiếp sự kiện quét mã."
      },
      {
        q: "Tôi có thể thay đổi thông tin người nhận vé sau khi mua không?",
        a: "Hiện tại, vì lý do an ninh, vé điện tử được liên kết trực tiếp với email đăng ký mua ban đầu. Bạn có thể gửi yêu cầu hỗ trợ chuyển đổi thông tin vé trước sự kiện ít nhất 24h."
      }
    ]
  };

  const currentFaqs = faqs[role] || faqs.ATTENDEE;

  const handleTicketSubmit = async (e) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim() || !ticketCategory) {
      toast.error('Vui lòng điền đầy đủ tiêu đề, danh mục sự cố và mô tả chi tiết!');
      return;
    }

    try {
      setTicketSubmitting(true);
      const selectedCategory = getCategories().find((c) => c.value === ticketCategory);
      const categoryLabel = selectedCategory?.label || ticketCategory;

      let stdCategory = 'OTHER';
      let stdColor = 'slate';
      let stdSentiment = 'Trung lập';
      let stdSeverity = 'Trung bình';

      if (['TECH_ISSUE', 'SERVER_INFRA'].includes(ticketCategory)) {
        stdCategory = 'TECH_ISSUE';
        stdColor = 'slate';
        stdSeverity = 'Cao';
      } else if (['PAYMENT_PAYOUT', 'PAYMENT_ISSUE'].includes(ticketCategory)) {
        stdCategory = 'PAYMENT';
        stdColor = 'amber';
        stdSentiment = 'Tiêu cực';
        stdSeverity = 'Cao';
      } else if (['SECURITY_ALERT', 'EVENT_APPROVAL'].includes(ticketCategory)) {
        stdCategory = 'CONTENT_REPORT';
        stdColor = 'red';
        stdSentiment = 'Tiêu cực';
        stdSeverity = 'Cao';
      } else if (['ORDER_ISSUE', 'SERVICE_CATALOG', 'TICKETING'].includes(ticketCategory)) {
        stdCategory = 'SERVICE_ORDER';
        stdColor = 'purple';
        stdSentiment = 'Trung lập';
      } else {
        stdCategory = 'SUGGESTION';
        stdColor = 'blue';
        stdSentiment = 'Tích cực';
        stdSeverity = 'Thấp';
      }

      const newTicket = {
        id: 'fb-' + Date.now(),
        name: user?.fullName || roleDisplayName,
        username: user?.email ? '@' + user.email.split('@')[0] : '@' + role.toLowerCase(),
        avatarUrl:
          user?.avatarUrl ||
          `https://avatar.vercel.sh/${encodeURIComponent(user?.fullName || role)}.png`,
        category: stdCategory,
        categoryLabel: categoryLabel,
        categoryColor: stdColor,
        timeText: 'Vừa xong',
        message: `${ticketSubject}: ${ticketMessage}`,
        status: 'PENDING',
        sentiment: stdSentiment,
        severity: stdSeverity,
        createdAt: new Date().toISOString(),
      };

      await feedbackService.create(newTicket);
      loadUserTickets();

      setSubmitSuccess(true);
      setTicketSubject('');
      setTicketCategory('');
      setTicketMessage('');

      toast.success('Đã gửi yêu cầu hỗ trợ thành công!');
      setTimeout(() => {
        setSubmitSuccess(false);
      }, 6000);
    } catch (err) {
      console.error('Lỗi khi gửi yêu cầu hỗ trợ:', err);
      toast.error('Không thể gửi yêu cầu hỗ trợ lúc này. Vui lòng thử lại sau!');
    } finally {
      setTicketSubmitting(false);
    }
  };

  const handleBotQuestionClick = (question, answer) => {
    setChatMessages(prev => [
      ...prev,
      { sender: 'user', text: question },
      { sender: 'bot', text: answer }
    ]);
  };

  // Calculator helper for Organizer
  const calculatePayout = () => {
    const tickets = parseFloat(calcTickets) || 0;
    const price = parseFloat(calcPrice) || 0;
    const comm = parseFloat(calcCommission) || 0;
    const gross = tickets * price;
    const fee = gross * (comm / 100);
    const net = gross - fee;

    return {
      gross: gross.toLocaleString('vi-VN') + ' đ',
      fee: fee.toLocaleString('vi-VN') + ' đ',
      net: net.toLocaleString('vi-VN') + ' đ'
    };
  };

  const payoutResult = calculatePayout();

  // Calculator helper for Vendor
  const calculateVendorPayout = () => {
    const val = parseFloat(vendorContractValue) || 0;
    const depRate = parseFloat(vendorDepositRate) || 0;
    const feeRate = parseFloat(vendorFeeRate) || 0;
    const deposit = val * (depRate / 100);
    const fee = val * (feeRate / 100);
    const net = val - fee;

    return {
      deposit: deposit.toLocaleString('vi-VN') + ' đ',
      fee: fee.toLocaleString('vi-VN') + ' đ',
      net: net.toLocaleString('vi-VN') + ' đ'
    };
  };

  const vendorPayoutResult = calculateVendorPayout();

  // Danh mục sự cố phù hợp từng vai trò
  const getCategories = () => {
    if (role === 'VENDOR') {
      return [
        { value: 'ORDER_ISSUE', label: 'Xác nhận đơn hàng & Hợp đồng dịch vụ' },
        { value: 'PAYMENT_PAYOUT', label: 'Quyết toán tiền cọc / Rút tiền về ngân hàng' },
        { value: 'SERVICE_CATALOG', label: 'Đăng tải dịch vụ & Danh mục thiết bị' },
        { value: 'TECH_ISSUE', label: 'Lỗi kỹ thuật hệ thống / Ứng dụng' },
        { value: 'OTHER', label: 'Yêu cầu hỗ trợ khác' },
      ];
    }
    if (role === 'ORGANIZER') {
      return [
        { value: 'EVENT_APPROVAL', label: 'Kiểm duyệt sự kiện & Đăng bán vé' },
        { value: 'PAYMENT_PAYOUT', label: 'Đối soát & Rút doanh thu bán vé' },
        { value: 'TICKETING', label: 'Cấu hình loại vé & Mã giảm giá' },
        { value: 'TECH_ISSUE', label: 'Lỗi kỹ thuật check-in QR / Hệ thống' },
        { value: 'OTHER', label: 'Yêu cầu hỗ trợ khác' },
      ];
    }
    if (role === 'ADMIN') {
      return [
        { value: 'SERVER_INFRA', label: 'Hạ tầng máy chủ & Cơ sở dữ liệu' },
        { value: 'SECURITY_ALERT', label: 'Cảnh báo an ninh & Xác thực 2FA' },
        { value: 'API_INTEGRATION', label: 'Tích hợp Stripe / SendGrid API' },
        { value: 'OTHER', label: 'Yêu cầu hỗ trợ khác' },
      ];
    }
    return [
      { value: 'TICKET_ISSUE', label: 'Vấn đề vé điện tử & Mã QR check-in' },
      { value: 'PAYMENT_ISSUE', label: 'Thanh toán vé & Chính sách hoàn tiền' },
      { value: 'EVENT_INFO', label: 'Thông tin địa điểm & Lịch trình sự kiện' },
      { value: 'TECH_ISSUE', label: 'Lỗi ứng dụng di động / Tài khoản' },
      { value: 'OTHER', label: 'Yêu cầu hỗ trợ khác' },
    ];
  };

  return (
    <div className="flex flex-col h-full bg-[#f8fafc] font-sans overflow-y-auto no-scrollbar">

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-800 text-white py-14 px-10 relative overflow-hidden flex-shrink-0">
        <div className="absolute top-0 right-0 w-96 h-96 bg-white/5 rounded-full blur-3xl -translate-y-12 translate-x-12 pointer-events-none"></div>
        <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-purple-500/10 rounded-full blur-2xl pointer-events-none"></div>

        <div className="max-w-[1200px] mx-auto space-y-6 relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/10 backdrop-blur-md rounded-full text-xs font-black uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
            <span>Trang Hỗ Trợ Hệ Thống</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-none">
            {role === 'ADMIN' ? 'Trung tâm Hỗ trợ Quản trị viên' :
             role === 'ORGANIZER' ? 'Trung tâm Hỗ trợ Nhà tổ chức' :
             role === 'VENDOR' ? 'Trung tâm Hỗ trợ Đối tác Cung cấp (Vendor)' :
             'Trung tâm Hỗ trợ Người tham gia'}
          </h1>
          <p className="text-indigo-100 max-w-xl font-bold text-sm lg:text-base leading-relaxed">
            {role === 'ADMIN' ? 'Công cụ hướng dẫn vận hành hệ thống, tối ưu máy chủ, sao lưu dữ liệu và xử lý các phản hồi khẩn cấp.' :
             role === 'ORGANIZER' ? 'Giải đáp thắc mắc về tạo sự kiện, thiết lập loại vé, đối soát tài chính và quyết toán doanh thu bán vé.' :
             role === 'VENDOR' ? 'Tìm kiếm câu trả lời về đăng tải dịch vụ, quản lý đơn đặt hàng (booking), đối soát thanh toán cọc và kết nối với Nhà tổ chức.' :
             'Tìm kiếm câu trả lời nhanh chóng về vé điện tử, thanh toán, mã QR check-in và quyền lợi khi tham dự sự kiện.'}
          </p>

          {/* Search Box */}
          <div className="max-w-xl relative mt-4">
            <Search className="w-5 h-5 text-slate-400 absolute left-5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Nhập câu hỏi hoặc từ khóa tìm kiếm..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-14 pr-6 py-4 bg-white rounded-lg text-slate-700 font-bold text-sm shadow-lg focus:ring-4 focus:ring-indigo-500/20 outline-none border border-slate-200/60 transition-all placeholder:text-slate-400 placeholder:font-bold"
            />
          </div>
        </div>
      </div>

      {/* Main Grid Content */}
      <div className="max-w-[1200px] w-full mx-auto px-6 sm:px-10 py-12 grid grid-cols-12 gap-8 items-start">

        {/* Left Column: FAQ & Interactive Tools & Submitted Tickets (8/12) */}
        <div className="col-span-12 lg:col-span-8 space-y-8">

          {/* FAQ Section */}
          <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-100/50">
            <h2 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              <span>Câu Hỏi Thường Gặp (FAQs)</span>
            </h2>

            <div className="space-y-4">
              {currentFaqs
                .filter(faq => faq.q.toLowerCase().includes(searchQuery.toLowerCase()) || faq.a.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((faq, index) => (
                  <div
                    key={index}
                    className="border border-slate-100 rounded-2xl overflow-hidden transition-all duration-300"
                  >
                    <button
                      onClick={() => setActiveFaq(activeFaq === index ? null : index)}
                      className="w-full flex items-center justify-between p-5 bg-slate-50/50 hover:bg-slate-50 text-left font-black text-slate-700 text-sm transition-all"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${activeFaq === index ? 'rotate-180 text-indigo-600' : ''}`} />
                    </button>
                    {activeFaq === index && (
                      <div className="p-5 bg-white border-t border-slate-50 text-slate-500 text-xs leading-relaxed font-bold animate-in fade-in slide-in-from-top-2 duration-300">
                        {faq.a}
                      </div>
                    )}
                  </div>
                ))}

              {currentFaqs.filter(faq => faq.q.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 && (
                <div className="text-center py-10 space-y-2">
                  <AlertCircle className="w-12 h-12 text-slate-300 mx-auto" />
                  <p className="text-slate-400 font-bold text-sm">Không tìm thấy câu hỏi phù hợp!</p>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Tool based on role: ORGANIZER */}
          {role === 'ORGANIZER' && (
            <div className="bg-gradient-to-br from-indigo-900 to-purple-950 text-white rounded-[32px] p-8 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full blur-2xl -translate-y-8 translate-x-8"></div>

              <h2 className="text-lg font-black uppercase tracking-wider mb-6 flex items-center gap-2 text-indigo-200">
                <DollarSign className="w-5 h-5 text-indigo-400" />
                <span>Công Cụ Tính Doanh Thu Bán Vé Thực Nhận</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-indigo-300 uppercase tracking-widest">Số vé ước tính</label>
                  <input
                    type="number"
                    value={calcTickets}
                    onChange={(e) => setCalcTickets(e.target.value)}
                    className="w-full bg-white/10 border border-white/10 rounded-lg p-3.5 text-white font-bold text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-indigo-300 uppercase tracking-widest">Giá vé (đ)</label>
                  <input
                    type="number"
                    value={calcPrice}
                    onChange={(e) => setCalcPrice(e.target.value)}
                    className="w-full bg-white/10 border border-white/10 rounded-lg p-3.5 text-white font-bold text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-indigo-300 uppercase tracking-widest">Tỷ lệ hoa hồng (%)</label>
                  <input
                    type="number"
                    value={calcCommission}
                    onChange={(e) => setCalcCommission(e.target.value)}
                    className="w-full bg-white/10 border border-white/10 rounded-lg p-3.5 text-white font-bold text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-8 pt-6 border-t border-white/10">
                <div>
                  <p className="text-[10px] text-indigo-300 font-bold uppercase tracking-wider">Tổng Doanh Số</p>
                  <p className="text-xl font-black text-white mt-1">{payoutResult.gross}</p>
                </div>
                <div>
                  <p className="text-[10px] text-indigo-300 font-bold uppercase tracking-wider">Phí Nền Tảng</p>
                  <p className="text-xl font-black text-rose-400 mt-1">{payoutResult.fee}</p>
                </div>
                <div>
                  <p className="text-[10px] text-indigo-300 font-bold uppercase tracking-wider">Doanh Thu Nhận Về</p>
                  <p className="text-2xl font-black text-emerald-400 mt-1">{payoutResult.net}</p>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Tool based on role: VENDOR */}
          {role === 'VENDOR' && (
            <div className="bg-gradient-to-br from-blue-900 via-indigo-900 to-slate-900 text-white rounded-[32px] p-8 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full blur-2xl -translate-y-8 translate-x-8"></div>

              <h2 className="text-lg font-black uppercase tracking-wider mb-6 flex items-center gap-2 text-cyan-200">
                <Store className="w-5 h-5 text-cyan-400" />
                <span>Công Cụ Tính Tiền Cọc & Thu Nhập Dịch Vụ Vendor</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-cyan-300 uppercase tracking-widest">Giá trị dịch vụ (đ)</label>
                  <input
                    type="number"
                    value={vendorContractValue}
                    onChange={(e) => setVendorContractValue(e.target.value)}
                    className="w-full bg-white/10 border border-white/10 rounded-lg p-3.5 text-white font-bold text-sm outline-none focus:ring-2 focus:ring-cyan-500/50"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-cyan-300 uppercase tracking-widest">Tỷ lệ đặt cọc (%)</label>
                  <input
                    type="number"
                    value={vendorDepositRate}
                    onChange={(e) => setVendorDepositRate(e.target.value)}
                    className="w-full bg-white/10 border border-white/10 rounded-lg p-3.5 text-white font-bold text-sm outline-none focus:ring-2 focus:ring-cyan-500/50"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-cyan-300 uppercase tracking-widest">Phí dịch vụ sàn (%)</label>
                  <input
                    type="number"
                    value={vendorFeeRate}
                    onChange={(e) => setVendorFeeRate(e.target.value)}
                    className="w-full bg-white/10 border border-white/10 rounded-lg p-3.5 text-white font-bold text-sm outline-none focus:ring-2 focus:ring-cyan-500/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-8 pt-6 border-t border-white/10">
                <div>
                  <p className="text-[10px] text-cyan-300 font-bold uppercase tracking-wider">Tiền Cọc Nhận Trước</p>
                  <p className="text-xl font-black text-cyan-300 mt-1">{vendorPayoutResult.deposit}</p>
                </div>
                <div>
                  <p className="text-[10px] text-cyan-300 font-bold uppercase tracking-wider">Phí Nền Tảng</p>
                  <p className="text-xl font-black text-rose-400 mt-1">{vendorPayoutResult.fee}</p>
                </div>
                <div>
                  <p className="text-[10px] text-cyan-300 font-bold uppercase tracking-wider">Thực Nhận Tổng Hợp Đồng</p>
                  <p className="text-2xl font-black text-emerald-400 mt-1">{vendorPayoutResult.net}</p>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Tool based on role: ADMIN */}
          {role === 'ADMIN' && (
            <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-100/50">
              <h2 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-indigo-600" />
                <span>Tiêu chuẩn Vận hành Hệ thống</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                  <h4 className="text-sm font-black text-slate-800">Thời gian phản hồi SLA</h4>
                  <p className="text-xs text-slate-500 leading-relaxed font-bold">Cam kết phản hồi phản hồi/khiếu nại kỹ thuật của người dùng trong vòng tối đa 2 giờ làm việc kể từ khi nhận được ticket.</p>
                </div>
                <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                  <h4 className="text-sm font-black text-slate-800">Chu kỳ kiểm tra hiệu năng</h4>
                  <p className="text-xs text-slate-500 leading-relaxed font-bold">Hệ thống tiến hành tự động hóa dọn dẹp cache Redis vào lúc 03:00 AM mỗi Chủ nhật để đảm bảo hiệu suất truy cập tốt nhất.</p>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Tool based on role: ATTENDEE */}
          {role === 'ATTENDEE' && (
            <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-100/50">
              <h2 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-indigo-600" />
                <span>Quyền Lợi & Hướng Dẫn Dành Cho Khách Tham Dự</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                  <h4 className="text-sm font-black text-slate-800">Bảo vệ quyền lợi vé điện tử</h4>
                  <p className="text-xs text-slate-500 leading-relaxed font-bold">Mỗi vé sự kiện có mã QR duy nhất với chữ ký số bảo mật, hỗ trợ đổi trả nếu sự kiện thay đổi lịch trình theo quy định của Ban tổ chức.</p>
                </div>
                <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                  <h4 className="text-sm font-black text-slate-800">Check-in một chạm siêu tốc</h4>
                  <p className="text-xs text-slate-500 leading-relaxed font-bold">Mở mã QR tại mục 'Vé của tôi' ngay trên điện thoại để nhân viên quét mã check-in qua cổng chỉ trong 1-2 giây không cần in vé giấy.</p>
                </div>
              </div>
            </div>
          )}

          {/* Recent Submitted Tickets & Admin Responses */}
          {userTickets.length > 0 && (
            <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-100/50 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                    <Clock className="w-5 h-5 text-indigo-600" />
                    <span>Yêu Cầu Đã Gửi Của Bạn ({userTickets.length})</span>
                  </h3>
                  <p className="text-xs text-slate-400 font-bold mt-1">
                    Theo dõi trạng thái xử lý và phản hồi trực tiếp từ Ban Quản Trị
                  </p>
                </div>
                <span className="px-3 py-1 bg-indigo-50 text-indigo-700 rounded-full text-xs font-black">
                  {userTickets.filter(t => t.status === 'RESOLVED').length}/{userTickets.length} Đã giải quyết
                </span>
              </div>

              <div className="space-y-4">
                {userTickets.map((t) => (
                  <div key={t.id} className="p-5 rounded-2xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 transition space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-800 line-clamp-1">
                        {t.message?.split(':')[0] || t.name}
                      </span>
                      <span
                        className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                          t.status === 'RESOLVED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : t.status === 'IN_PROGRESS'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-purple-50 text-purple-700 border-purple-200'
                        }`}
                      >
                        {t.status === 'RESOLVED'
                          ? 'Đã giải quyết'
                          : t.status === 'IN_PROGRESS'
                          ? 'Đang xử lý'
                          : 'Chờ xử lý'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium leading-relaxed">{t.message}</p>
                    {t.adminReply && (
                      <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-100 text-xs font-medium text-emerald-950 mt-2 space-y-1">
                        <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Phản hồi của Admin:</span>
                        </div>
                        <p className="leading-relaxed pl-5.5 font-medium">{t.adminReply}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Support Form & AI Chatbot Trigger (4/12) */}
        <div className="col-span-12 lg:col-span-4 space-y-8 lg:sticky lg:top-24">

          {/* Submit Support Ticket Form */}
          <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100/50 space-y-6">
            <div>
              <h2 className="text-xl font-black text-slate-800 mb-1 flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-indigo-600" />
                <span>Gửi Yêu Cầu Hỗ Trợ</span>
              </h2>
              <p className="text-xs text-slate-400 font-bold">Gửi khiếu nại, góp ý hoặc báo cáo sự cố trực tiếp tới Admin.</p>
            </div>

            {submitSuccess && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-800 font-bold leading-relaxed flex items-center gap-3 animate-in fade-in duration-300">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Đã gửi yêu cầu hỗ trợ thành công! Ban Quản Trị đã nhận được thông tin và sẽ phản hồi sớm nhất.</span>
              </div>
            )}

            <form onSubmit={handleTicketSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Tiêu đề yêu cầu</label>
                <input
                  type="text"
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="Tóm tắt ngắn gọn vấn đề cần hỗ trợ..."
                  className="w-full bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-slate-700 font-bold text-xs outline-none focus:ring-4 focus:ring-indigo-500/5 focus:bg-white focus:border-indigo-500/20 transition-all placeholder:text-slate-400"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Danh mục sự cố</label>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-slate-700 font-bold text-xs outline-none focus:ring-4 focus:ring-indigo-500/5 focus:bg-white focus:border-indigo-500/20 transition-all cursor-pointer"
                  required
                >
                  <option value="">-- Chọn danh mục --</option>
                  {getCategories().map((cat) => (
                    <option key={cat.value} value={cat.value}>{cat.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Mô tả chi tiết</label>
                <textarea
                  rows={4}
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder="Mô tả cụ thể sự cố bạn gặp phải để chúng tôi hỗ trợ nhanh nhất..."
                  className="w-full bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-slate-700 font-medium text-xs outline-none focus:ring-4 focus:ring-indigo-500/5 focus:bg-white focus:border-indigo-500/20 transition-all placeholder:text-slate-400"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={ticketSubmitting}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white rounded-xl font-black text-[11px] uppercase tracking-wider shadow-lg shadow-indigo-200 transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
              >
                {ticketSubmitting ? (
                  <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <span>Gửi yêu cầu ngay</span>
                    <Send className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Contact Channels */}
          <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-100/50 space-y-4">
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-2">Kênh Liên Hệ Khẩn Cấp</h3>
            <div className="flex items-center gap-4 p-4 bg-slate-50 rounded-2xl border border-slate-100">
               <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                  <PhoneCall className="w-5 h-5" />
               </div>
               <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Hotline 24/7</p>
                  <p className="text-sm font-black text-slate-800">1900 6868 (Phím 3)</p>
               </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Action Button (FAB) for FAQ Support Assistant */}
      <button
        onClick={() => setChatOpen(!chatOpen)}
        className="fixed bottom-8 right-8 w-16 h-16 bg-gradient-to-tr from-indigo-600 to-purple-600 text-white rounded-full shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-50 animate-pulse"
      >
        <Sparkles className="w-7 h-7" />
      </button>

      {/* FAQ Support Assistant Widget Overlay */}
      {chatOpen && (
        <div className="fixed bottom-28 right-8 w-[380px] h-[500px] bg-white rounded-[32px] shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-slate-100 flex flex-col overflow-hidden z-50 animate-in slide-in-from-bottom-6 duration-300">
          {/* Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-6 flex justify-between items-center flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-white/20 rounded-full flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-yellow-300" />
              </div>
              <div>
                <h3 className="font-black text-sm">Trợ lý hỗ trợ – câu hỏi thường gặp</h3>
                <p className="text-[9px] text-indigo-200 font-bold uppercase tracking-widest">Trợ lý hỗ trợ 24/7</p>
              </div>
            </div>
            <button onClick={() => setChatOpen(false)} className="text-white hover:text-indigo-200 transition-all font-bold text-sm">✕</button>
          </div>

          {/* Messages Body */}
          <div className="flex-1 p-6 overflow-y-auto no-scrollbar space-y-4 bg-slate-50/50">
            {chatMessages.map((msg, index) => (
              <div
                key={index}
                className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in duration-300`}
              >
                <div className={`max-w-[75%] px-4.5 py-3 rounded-2xl text-xs font-semibold leading-relaxed shadow-sm ${
                  msg.sender === 'user'
                  ? 'bg-indigo-600 text-white rounded-tr-none'
                  : 'bg-white text-slate-600 border border-slate-100 rounded-tl-none'
                }`}>
                  {msg.text}
                </div>
              </div>
            ))}
          </div>

          {/* Preset Questions Selector */}
          <div className="p-4 border-t border-slate-100 bg-white flex flex-col gap-2 flex-shrink-0">
            <p className="text-[9px] text-slate-400 font-black uppercase tracking-wider ml-1">Chọn câu hỏi nhanh:</p>
            <div className="flex flex-col gap-1.5 max-h-[120px] overflow-y-auto no-scrollbar">
              {role === 'VENDOR' && (
                <>
                  <button
                    onClick={() => handleBotQuestionClick("Khi nào nhận được tiền cọc đơn hàng?", "Tiền đặt cọc của Nhà tổ chức sẽ được giải ngân vào số tài khoản ngân hàng của bạn trong vòng 24 giờ sau khi hai bên xác nhận đơn.")}
                    className="text-[11px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 p-2.5 rounded-xl text-left transition-all flex items-center justify-between"
                  >
                    <span>Khi nào nhận được tiền cọc đơn hàng?</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => handleBotQuestionClick("Làm sao thêm danh mục dịch vụ mới?", "Bạn vào mục 'Dịch vụ', nhấn '+ Thêm dịch vụ mới' và chọn đúng danh mục ngành hàng để Ban tổ chức dễ dàng tìm thấy.")}
                    className="text-[11px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 p-2.5 rounded-xl text-left transition-all flex items-center justify-between"
                  >
                    <span>Làm sao thêm danh mục dịch vụ mới?</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </>
              )}

              {role === 'ORGANIZER' && (
                <>
                  <button
                    onClick={() => handleBotQuestionClick("Làm thế nào rút tiền doanh số?", "Để rút tiền, bạn vào mục 'Tài chính', nhấp vào sự kiện đã kết thúc và chọn 'Yêu cầu rút tiền'. Admin sẽ duyệt chuyển khoản trong 24h làm việc.")}
                    className="text-[11px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 p-2.5 rounded-xl text-left transition-all flex items-center justify-between"
                  >
                    <span>Làm thế nào rút tiền doanh số?</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => handleBotQuestionClick("Phí hoa hồng nền tảng bao nhiêu?", "Mức hoa hồng nền tảng mặc định là 15% tổng doanh số bán vé, được trừ tự động trước khi quyết toán.")}
                    className="text-[11px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 p-2.5 rounded-xl text-left transition-all flex items-center justify-between"
                  >
                    <span>Phí hoa hồng nền tảng bao nhiêu?</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </>
              )}

              {role === 'ATTENDEE' && (
                <>
                  <button
                    onClick={() => handleBotQuestionClick("Tôi không nhận được mã QR?", "Mã QR được đính kèm ở email xác nhận, và luôn hiển thị tại mục 'Vé & Đăng ký' trong tài khoản cá nhân của bạn.")}
                    className="text-[11px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 p-2.5 rounded-xl text-left transition-all flex items-center justify-between"
                  >
                    <span>Tôi không nhận được mã QR?</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => handleBotQuestionClick("Chính sách đổi trả/hủy vé?", "Nếu sự kiện bị hủy từ phía Nhà tổ chức, bạn được hoàn tiền 100%. Nếu muốn tự hủy vé, vui lòng xem điều khoản riêng từng sự kiện.")}
                    className="text-[11px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 p-2.5 rounded-xl text-left transition-all flex items-center justify-between"
                  >
                    <span>Chính sách đổi trả/hủy vé?</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </>
              )}

              {role === 'ADMIN' && (
                <>
                  <button
                    onClick={() => handleBotQuestionClick("Duyệt nhanh sự kiện?", "Vào trang quản lý Sự kiện, lọc danh sách 'Chờ phê duyệt' và bấm chọn Approve để xuất bản sự kiện ra trang chủ.")}
                    className="text-[11px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 p-2.5 rounded-xl text-left transition-all flex items-center justify-between"
                  >
                    <span>Duyệt nhanh sự kiện?</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => handleBotQuestionClick("Khôi phục DB từ file dump SQL?", "Truy cập Settings -> Sao lưu & Khôi phục. Sử dụng terminal của máy chủ hoặc Docker Exec để chạy câu lệnh psql import file dump.")}
                    className="text-[11px] font-bold text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 p-2.5 rounded-xl text-left transition-all flex items-center justify-between"
                  >
                    <span>Khôi phục DB từ file dump SQL?</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default SupportPage;
