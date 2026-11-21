import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { feedbackService } from '@/services/attendee/feedbackService';
import {
  MessageSquare,
  Search,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Flag,
  EyeOff,
  History,
  Send,
  User,
  ShieldCheck,
  Info,
  Clock,
  ArrowRight,
  X
} from 'lucide-react';

const STANDARD_CATEGORIES = [
  { key: 'TECH_ISSUE', label: 'KỸ THUẬT' },
  { key: 'PAYMENT', label: 'THANH TOÁN' },
  { key: 'CONTENT_REPORT', label: 'VI PHẠM' },
  { key: 'SERVICE_ORDER', label: 'DỊCH VỤ' },
  { key: 'SUGGESTION', label: 'GÓP Ý' },
  { key: 'OTHER', label: 'HỖ TRỢ' }
];

const FeedbackPage = () => {
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending'); // 'all' or 'pending'
  const [searchQuery, setSearchQuery] = useState('');

  // Loaded Stats & Stream Data - initialized with clean 0 data
  const [sentiment, setSentiment] = useState({ positive: 0, neutral: 0, negative: 0 });
  const [trendsThisMonth, setTrendsThisMonth] = useState(
    STANDARD_CATEGORIES.map(c => ({ category: c.label, count: 0 }))
  );
  const [trendsLastMonth, setTrendsLastMonth] = useState(
    STANDARD_CATEGORIES.map(c => ({ category: c.label, count: 0 }))
  );
  const [activeMonth, setActiveMonth] = useState('thisMonth'); // 'thisMonth' or 'lastMonth'
  const [items, setItems] = useState([]);
  const [logs, setLogs] = useState([]);

  // Modal Interaction State
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState('reply'); // 'reply' or 'warn'
  const [selectedItem, setSelectedItem] = useState(null);
  const [inputText, setInputText] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const response = await feedbackService.getPage();
      if (response?.data) {
        if (response.data.sentiment) setSentiment(response.data.sentiment);
        if (response.data.trendsThisMonth) setTrendsThisMonth(response.data.trendsThisMonth);
        if (response.data.trendsLastMonth) setTrendsLastMonth(response.data.trendsLastMonth);
        if (response.data.items) setItems(response.data.items);
        if (response.data.logs) setLogs(response.data.logs);
      }
    } catch (error) {
      console.error('Lỗi khi tải danh sách phản hồi hệ thống', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAction = async (item, actionType, text = '') => {
    try {
      setActionSubmitting(true);
      await feedbackService.action({
        feedbackId: item.id,
        actionType: actionType,
        replyText: text,
        item: item
      });

      // Reset Modal state
      setShowModal(false);
      setInputText('');
      setSelectedItem(null);

      // Refresh Data immediately
      await fetchData();

      const successMsg =
        actionType === 'TRANSFER_TECH' ? 'Đã chuyển báo cáo sự cố sang Đội ngũ Kỹ thuật!' :
        actionType === 'WARN' ? 'Đã gửi cảnh báo vi phạm tới người dùng!' :
        actionType === 'HIDE' ? 'Đã ẩn nội dung vi phạm khỏi hệ thống!' :
        actionType === 'REPLY' ? 'Đã gửi phản hồi tới người dùng thành công!' :
        'Đã xử lý phản hồi thành công!';
      toast.success(successMsg);
    } catch (error) {
      console.error('Lỗi khi xử lý phản hồi', error);
      toast.error('Không thể thực hiện thao tác xử lý. Vui lòng thử lại!');
    } finally {
      setActionSubmitting(false);
    }
  };

  const openActionModal = (item, type) => {
    setSelectedItem(item);
    setModalType(type);
    setInputText(
      type === 'reply'
        ? `Chào ${item.name.split(' ').pop()}, chúng tôi đã tiếp nhận phản hồi của bạn và đang tiến hành xử lý. Trân trọng cảm ơn bạn!`
        : `Cảnh báo: Nội dung phản ánh của bạn vi phạm điều khoản cộng đồng hoặc không chính xác.`
    );
    setShowModal(true);
  };

  // Filter items dynamically by status tab & search input
  const filteredItems = items.filter(item => {
    const isPending = item.status === 'PENDING' || item.status === 'IN_PROGRESS';
    const matchesStatus = filter === 'all' || isPending;
    const matchesSearch =
      (item.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.message || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.categoryLabel || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const pendingCount = items.filter(i => i.status === 'PENDING' || i.status === 'IN_PROGRESS').length;
  const totalCount = items.length;

  const currentTrends = activeMonth === 'thisMonth' ? trendsThisMonth : trendsLastMonth;
  const maxTrendCount = Math.max(...currentTrends.map(t => t.count), 1);

  return (
    <div className="max-w-[1400px] mx-auto space-y-6 font-sans animate-in fade-in duration-500">
      {/* Header section with Dynamic Search Input */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight flex items-center gap-2 font-headline">
            Xử Lý Phản Hồi
          </h1>
          <p className="text-sm text-slate-500 mt-1 font-medium">
            Theo dõi, tiếp nhận đóng góp, phân tích cảm xúc và xử lý phản ánh từ người dùng trên toàn hệ thống
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm phản hồi..."
            className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-12 pr-4 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* Top Analysis Section */}
      <div className="grid grid-cols-12 gap-6 lg:gap-8">

        {/* Sentiment Analysis Card */}
        <div className="col-span-12 lg:col-span-4 bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-100 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-6">
            <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-800">Phân tích Cảm xúc</h2>
              <p className="text-xs text-slate-400 font-medium">Tính toán trực tiếp từ dữ liệu thực tế</p>
            </div>
          </div>

          <div className="space-y-6 flex-1 flex flex-col justify-center">
            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="text-sm font-bold text-slate-500">Tích cực</span>
                <span className="text-lg font-black text-primary">{sentiment.positive}%</span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-1000"
                  style={{ width: `${sentiment.positive}%` }}
                ></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="text-sm font-bold text-slate-500">Trung lập</span>
                <span className="text-lg font-black text-slate-500">{sentiment.neutral}%</span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-slate-400 rounded-full transition-all duration-1000"
                  style={{ width: `${sentiment.neutral}%` }}
                ></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="text-sm font-bold text-slate-500">Tiêu cực</span>
                <span className="text-lg font-black text-red-500">{sentiment.negative}%</span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-red-500 rounded-full transition-all duration-1000"
                  style={{ width: `${sentiment.negative}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>

        {/* Issue Trends Chart Card */}
        <div className="col-span-12 lg:col-span-8 bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-800">Xu hướng Báo cáo Sự cố</h2>
                <p className="text-xs text-slate-400 font-medium">Số lượng thực tế theo từng danh mục</p>
              </div>
            </div>
            <div className="flex bg-slate-50 p-1 rounded-xl">
              <button
                onClick={() => setActiveMonth('thisMonth')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeMonth === 'thisMonth'
                    ? 'bg-white shadow-sm text-primary'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                Tháng này
              </button>
              <button
                onClick={() => setActiveMonth('lastMonth')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeMonth === 'lastMonth'
                    ? 'bg-white shadow-sm text-primary'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                Tháng trước
              </button>
            </div>
          </div>

          <div className="h-[200px] flex items-end justify-between px-2 sm:px-4 pb-4 relative">
            {/* Horizontal grid lines */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-5 pb-8">
              <div className="border-t border-slate-900 w-full h-[1px]"></div>
              <div className="border-t border-slate-900 w-full h-[1px]"></div>
              <div className="border-t border-slate-900 w-full h-[1px]"></div>
            </div>

            {currentTrends.map((t, idx) => {
              const hasData = t.count > 0;
              const barHeight = hasData ? Math.max(24, (t.count / maxTrendCount) * 130) : 8;
              const isTech = t.category === 'KỸ THUẬT';
              return (
                <div key={idx} className="flex flex-col items-center gap-2 w-full group relative z-10">
                  <div
                    className={`w-12 sm:w-16 rounded-t-xl transition-all duration-700 relative ${
                      hasData
                        ? isTech
                          ? 'bg-primary shadow-lg shadow-primary/20 hover:bg-primary-hover'
                          : 'bg-indigo-400 hover:bg-indigo-500 shadow-md shadow-indigo-100'
                        : 'bg-slate-100 group-hover:bg-slate-200'
                    }`}
                    style={{ height: `${barHeight}px` }}
                  >
                    <span
                      className={`absolute -top-6 left-1/2 -translate-x-1/2 text-[11px] font-black transition-all duration-200 ${
                        hasData ? 'text-primary scale-100' : 'text-slate-400 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {t.count}
                    </span>
                  </div>
                  <span
                    className={`text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-center line-clamp-1 ${
                      hasData && isTech ? 'text-primary' : hasData ? 'text-slate-700' : 'text-slate-400'
                    }`}
                  >
                    {t.category}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Stream Section */}
      <div className="grid grid-cols-12 gap-6 lg:gap-8 pt-4">

        {/* Feedback Stream (8/12) */}
        <div className="col-span-12 lg:col-span-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-800">Luồng Phản hồi Mới</h2>
              <p className="text-xs text-slate-400 font-medium mt-0.5">Tiếp nhận khiếu nại, báo lỗi và góp ý từ các role</p>
            </div>
            <div className="flex bg-slate-100/80 p-1 rounded-2xl border border-slate-200/50 self-start sm:self-auto">
              <button
                onClick={() => setFilter('all')}
                className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  filter === 'all'
                    ? 'bg-white shadow-md text-primary'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Tất cả ({totalCount})
              </button>
              <button
                onClick={() => setFilter('pending')}
                className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  filter === 'pending'
                    ? 'bg-primary text-white shadow-lg shadow-primary/25'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Cần xử lý ({pendingCount})
              </button>
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl p-16 shadow-sm border border-slate-100 flex flex-col items-center justify-center gap-4">
              <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
              <p className="text-sm font-bold text-slate-400">Đang tải luồng phản hồi...</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white rounded-2xl p-16 shadow-sm border border-slate-100 text-center">
              <p className="text-slate-500 font-bold text-base">
                {filter === 'pending' ? 'Tuyệt vời! Hiện không còn phản hồi nào cần xử lý.' : 'Không tìm thấy phản hồi nào phù hợp!'}
              </p>
              <p className="text-xs text-slate-400 mt-1">Khi người dùng gửi yêu cầu từ trang Hỗ trợ, dữ liệu sẽ lập tức xuất hiện tại đây.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-100 transition-all hover:border-primary/20 group"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex gap-4 items-center">
                      <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-primary/10 bg-slate-100 shrink-0">
                        <img
                          src={item.avatarUrl}
                          alt={item.name}
                          onError={(e) => {
                            e.target.src = 'https://avatar.vercel.sh/user.png';
                          }}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div>
                        <h4 className="text-base sm:text-lg font-black text-slate-800">{item.name}</h4>
                        <p className="text-xs text-slate-400 font-medium flex items-center gap-1 mt-0.5">
                          {item.username} <span className="opacity-30">•</span> <Clock className="w-3 h-3" /> {item.timeText}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          item.categoryColor === 'red'
                            ? 'bg-red-50 text-red-600 border-red-200'
                            : item.categoryColor === 'amber'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : item.categoryColor === 'purple'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : item.categoryColor === 'blue'
                            ? 'bg-blue-50 text-primary border-blue-200'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {item.categoryLabel}
                      </span>
                    </div>
                  </div>

                  <p className="text-slate-700 leading-relaxed mb-6 text-sm sm:text-base font-medium">
                    "{item.message}"
                  </p>

                  {/* Admin Reply Note if already answered */}
                  {item.adminReply && (
                    <div className="mb-6 p-4 rounded-xl bg-slate-50 border border-slate-100 text-xs font-medium text-slate-700">
                      <span className="font-bold text-primary">Phản hồi của Admin: </span>
                      {item.adminReply}
                    </div>
                  )}

                  {/* Actions Section */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.status === 'RESOLVED' ? (
                        <span className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-200">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Đã xử lý thành công
                        </span>
                      ) : (
                        <>
                          {/* Core Action: Mark as Resolved */}
                          <button
                            onClick={() => handleAction(item, 'APPROVE')}
                            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-2xl text-xs font-bold shadow-md shadow-primary/25 hover:bg-primary-hover transition-all active:scale-95"
                          >
                            <CheckCircle2 className="w-4 h-4" /> Đã xử lý
                          </button>

                          {/* Reply Modal */}
                          <button
                            onClick={() => openActionModal(item, 'reply')}
                            className="flex items-center gap-2 px-5 py-2.5 bg-slate-100 rounded-2xl text-xs font-bold text-slate-700 hover:bg-slate-200 hover:text-primary transition-all active:scale-95"
                          >
                            <Send className="w-4 h-4" /> Phản hồi
                          </button>

                          {/* Specific Category Action Buttons */}
                          {item.category === 'TECH_ISSUE' && item.status !== 'IN_PROGRESS' && (
                            <button
                              onClick={() => handleAction(item, 'TRANSFER_TECH')}
                              className="flex items-center gap-2 px-5 py-2.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-2xl text-xs font-bold hover:bg-indigo-100 transition-all active:scale-95"
                            >
                              <ShieldCheck className="w-4 h-4" /> Chuyển Tech-Team
                            </button>
                          )}

                          {item.category === 'CONTENT_REPORT' && (
                            <>
                              <button
                                onClick={() => openActionModal(item, 'warn')}
                                className="flex items-center gap-2 px-5 py-2.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-2xl text-xs font-bold hover:bg-amber-100 transition-all active:scale-95"
                              >
                                <Flag className="w-4 h-4" /> Cảnh cáo
                              </button>
                              <button
                                onClick={() => handleAction(item, 'HIDE')}
                                className="flex items-center gap-2 px-5 py-2.5 bg-slate-100 rounded-2xl text-xs font-bold text-slate-600 hover:bg-slate-200 transition-all active:scale-95"
                              >
                                <EyeOff className="w-4 h-4" /> Ẩn nội dung
                              </button>
                            </>
                          )}

                          {item.status === 'IN_PROGRESS' && (
                            <span className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-50 text-amber-700 text-xs font-bold rounded-xl border border-amber-200">
                              <Clock className="w-3.5 h-3.5 text-amber-600" /> Đang xử lý kỹ thuật
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <div className="text-right">
                      {item.sentiment && (
                        <p className="text-xs font-bold text-slate-400">
                          Cảm xúc: <span className={`font-black ${
                            item.sentiment === 'Tích cực' ? 'text-primary' :
                            item.sentiment === 'Tiêu cực' ? 'text-red-500' : 'text-slate-600'
                          }`}>{item.sentiment}</span>
                        </p>
                      )}
                      {item.severity && (
                        <p className="text-xs font-bold text-slate-400 mt-0.5">
                          Mức độ: <span className={`font-black ${
                            item.severity === 'Cao' ? 'text-red-500' :
                            item.severity === 'Trung bình' ? 'text-amber-500' : 'text-slate-500'
                          }`}>{item.severity}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Panel (4/12) */}
        <div className="col-span-12 lg:col-span-4 space-y-8">

          {/* Communication Log */}
          <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-100">
            <h3 className="text-lg font-extrabold text-slate-800 mb-6 flex items-center gap-2">
              Nhật ký Giao tiếp
            </h3>

            {loading ? (
              <div className="py-8 flex flex-col items-center gap-2">
                <div className="w-6 h-6 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                <p className="text-[10px] font-bold text-slate-400">Đang tải nhật ký...</p>
              </div>
            ) : logs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 font-medium">
                Chưa có nhật ký giao tiếp nào được ghi nhận.
              </div>
            ) : (
              <div className="space-y-6 max-h-[480px] overflow-y-auto pr-1">
                {logs.map((log, idx) => (
                  <div key={idx} className="flex gap-4 group">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center border shrink-0 ${
                          log.logType === 'alert'
                            ? 'bg-red-50 text-red-500 border-red-100'
                            : log.logType === 'system'
                            ? 'bg-slate-100 text-slate-500 border-slate-200'
                            : 'bg-indigo-50 text-primary border-indigo-100'
                        }`}
                      >
                        {log.logType === 'alert' ? (
                          <AlertTriangle className="w-5 h-5" />
                        ) : log.logType === 'system' ? (
                          <Info className="w-5 h-5" />
                        ) : (
                          <User className="w-5 h-5" />
                        )}
                      </div>
                      {idx < logs.length - 1 && <div className="w-[2px] h-full bg-slate-50 my-2"></div>}
                    </div>
                    <div className="bg-slate-50/80 rounded-xl p-4 sm:p-5 hover:bg-slate-50 transition-all flex-1">
                      <p
                        className={`text-xs font-black mb-2 uppercase tracking-wider ${
                          log.logType === 'alert'
                            ? 'text-red-600'
                            : log.logType === 'system'
                            ? 'text-slate-800'
                            : 'text-primary'
                        }`}
                      >
                        {log.sender} → {log.receiver}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed font-medium">
                        "{log.message}"
                      </p>
                      <p className="text-[10px] text-slate-400 mt-3 font-bold">{log.timeText}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Help Center CTA */}
          <div className="bg-primary rounded-2xl p-6 sm:p-8 shadow-xl shadow-primary/20 relative overflow-hidden group">
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-3xl group-hover:scale-150 transition-transform duration-700"></div>
            <div className="relative z-10 space-y-4">
              <h3 className="text-xl font-black text-white leading-tight">Trung tâm Hỗ trợ Admin</h3>
              <p className="text-white/80 text-xs sm:text-sm leading-relaxed font-medium">
                Cần hỗ trợ phối hợp xử lý các sự cố phức tạp hoặc tranh chấp hợp đồng? Kết nối nhanh với bộ phận Pháp lý & Kỹ thuật.
              </p>
              <button className="w-full py-3 bg-white/20 hover:bg-white text-white hover:text-primary backdrop-blur-md rounded-xl font-bold text-xs transition-all duration-300 active:scale-95">
                Liên hệ Pháp lý & Kỹ thuật
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* MODAL DIALOG - CUSTOM OVERLAY FOR INTERACTIVE ACTION */}
      {showModal && selectedItem && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 sm:p-8 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => {
                setShowModal(false);
                setSelectedItem(null);
              }}
              className="absolute right-6 top-6 p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-50 rounded-xl transition-all"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-extrabold text-slate-800 mb-2">
              {modalType === 'reply' ? 'Xử lý phản hồi & Trả lời người dùng' : 'Gửi cảnh báo vi phạm'}
            </h3>
            <p className="text-xs text-slate-500 font-medium mb-6">
              Người nhận: <span className="font-bold text-primary">{selectedItem.name} ({selectedItem.username})</span>
            </p>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Nội dung tin nhắn</label>
                <textarea
                  rows={4}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-slate-700 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none font-medium leading-relaxed"
                ></textarea>
              </div>

              <div className="flex gap-4 pt-4">
                <button
                  onClick={() => {
                    setShowModal(false);
                    setSelectedItem(null);
                  }}
                  className="flex-1 py-3 border-2 border-slate-100 hover:bg-slate-50 text-slate-500 text-xs font-black rounded-2xl transition-all active:scale-95"
                >
                  Hủy bỏ
                </button>
                <button
                  disabled={actionSubmitting}
                  onClick={() => handleAction(selectedItem, modalType === 'reply' ? 'REPLY' : 'WARN', inputText)}
                  className="flex-1 py-3 bg-primary hover:bg-primary-hover disabled:bg-slate-300 text-white text-xs font-black rounded-2xl shadow-lg shadow-primary/25 transition-all flex items-center justify-center gap-2 active:scale-95"
                >
                  {actionSubmitting ? (
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Xác nhận & Gửi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FeedbackPage;
