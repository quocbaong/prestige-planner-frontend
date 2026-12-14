import React, { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { Star, Heart, Lightbulb, ChevronDown, Smile, Check, CheckCircle2 } from 'lucide-react';
import { reviewService } from '@/services/attendee/reviewService';
import { eventService } from '@/services/events/eventService';

const RATING_LABELS = {
  5: 'Tuyệt vời nhất (5/5)',
  4: 'Rất hài lòng (4/5)',
  3: 'Khá tốt (3/5)',
  2: 'Cần cải thiện (2/5)',
  1: 'Chưa hài lòng (1/5)'
};

const AttendeeReviewPage = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [rating, setRating] = useState(5);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [likeText, setLikeText] = useState('');
  const [improveText, setImproveText] = useState('');
  const [pastReviews, setPastReviews] = useState([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [bannerError, setBannerError] = useState(false);
  const [, setError] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [dropdownOpen]);

  const prefillReview = useCallback((eventId, reviewsList) => {
    const existing = reviewsList.find(r => r.eventId === eventId);
    if (existing) {
      setRating(existing.rating);
      const comment = existing.comment || '';
      const matchLike = comment.match(/Thích nhất:\s*([\s\S]*?)(?=\nGóp ý:|$)/);
      const matchImprove = comment.match(/\nGóp ý:\s*([\s\S]*)$/);

      if (matchLike) setLikeText(matchLike[1].trim());
      else if (!matchImprove) setLikeText(comment);
      else setLikeText('');

      if (matchImprove) setImproveText(matchImprove[1].trim());
      else setImproveText('');
    } else {
      setRating(5);
      setLikeText('');
      setImproveText('');
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [eventsRes, reviewsRes] = await Promise.all([
        reviewService.listReviewableEvents(),
        reviewService.list()
      ]);

      const reviewableEvents = eventsRes.data || [];
      setEvents(reviewableEvents);

      const userReviews = reviewsRes.data || [];
      setPastReviews(userReviews);

      if (reviewableEvents.length > 0) {
        setSelectedEvent(reviewableEvents[0]);
        setBannerError(false);
        prefillReview(reviewableEvents[0].eventId, userReviews);
      }
    } catch (err) {
      console.error("Error loading review data:", err);
      setError("Không thể tải danh sách sự kiện đã tham gia. Vui lòng thử lại sau.");
    } finally {
      setLoading(false);
    }
  }, [prefillReview]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleEventChange = (event) => {
    setSelectedEvent(event);
    setBannerError(false);
    prefillReview(event.eventId, pastReviews);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEvent) return;

    const combinedComment = `Thích nhất: ${likeText.trim()}\nGóp ý: ${improveText.trim()}`;

    try {
      setSubmitting(true);
      const res = await reviewService.submit({
        eventId: selectedEvent.eventId,
        rating: rating,
        comment: combinedComment
      });

      const updatedReviews = [...pastReviews];
      const index = updatedReviews.findIndex(r => r.eventId === selectedEvent.eventId);
      if (index !== -1) {
        updatedReviews[index] = res.data;
      } else {
        updatedReviews.push(res.data);
      }
      setPastReviews(updatedReviews);

      toast.success("Đã gửi đánh giá thành công! Cảm ơn ý kiến của bạn.");
    } catch (err) {
      console.error("Error submitting review:", err);
      toast.error("Không thể gửi đánh giá. Vui lòng thử lại!");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-[60vh] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="px-6 py-16 bg-[#fbfcff] min-h-screen flex items-start justify-center">
        <div className="max-w-md w-full py-14 px-8 text-center flex flex-col items-center justify-center bg-white border border-slate-200 rounded-[24px] shadow-sm">
          <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-[16px] flex items-center justify-center mb-5">
            <Smile className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-black text-slate-900 mb-2">Chưa có sự kiện nào để đánh giá</h3>
          <p className="text-slate-500 text-[13px] font-medium leading-relaxed mb-7 max-w-xs">
            Bạn chỉ có thể đánh giá các sự kiện đã đặt vé thành công. Hãy khám phá các sự kiện thú vị xung quanh nhé!
          </p>
          <button
            onClick={() => navigate('/events')}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-[12px] font-bold text-xs transition-all shadow-sm active:scale-95 cursor-pointer"
          >
            Khám phá sự kiện ngay
          </button>
        </div>
      </div>
    );
  }

  const isAlreadyReviewed = selectedEvent && pastReviews.some(r => r.eventId === selectedEvent.eventId);
  const reviewedCount = events.filter(evt => pastReviews.some(r => r.eventId === evt.eventId)).length;
  const displayRating = hoveredRating || rating;
  const resolvedBanner = !bannerError && selectedEvent?.eventBannerUrl
    ? eventService.resolveMediaUrl(selectedEvent.eventBannerUrl)
    : null;

  return (
    <div className="px-6 lg:px-10 pt-4 lg:pt-6 pb-20 bg-[#fbfcff] min-h-screen">
      <div className="max-w-6xl mx-auto space-y-7">
        {/* Hero Banner */}
        <div className="relative w-full min-h-[260px] lg:min-h-[300px] rounded-[32px] overflow-hidden bg-slate-900 shadow-xl shadow-slate-900/10 flex items-end">
          {resolvedBanner ? (
            <>
              <img
                src={resolvedBanner}
                alt={selectedEvent?.eventTitle || 'Event'}
                onError={() => setBannerError(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-900/20 to-transparent" />
            </>
          ) : (
            <>
              <div className="absolute top-[-60px] right-[-60px] w-72 h-72 bg-indigo-600/25 blur-[90px] rounded-full pointer-events-none" />
              <div className="absolute bottom-[-60px] left-[-40px] w-64 h-64 bg-purple-600/20 blur-[90px] rounded-full pointer-events-none" />
            </>
          )}

          <div className="relative z-10 w-full px-8 py-8 lg:px-12 lg:py-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <h1 className="text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight">
                Bạn thấy sự kiện thế nào?
              </h1>
              <p className="text-slate-200 text-sm lg:text-base font-medium leading-relaxed">
                Chia sẻ trải nghiệm của bạn tại sự kiện{' '}
                <span className="text-indigo-300 font-bold">&ldquo;{selectedEvent?.eventTitle}&rdquo;</span>{' '}
                để ban tổ chức phục vụ tốt hơn.
              </p>
            </div>

            <div className="bg-white/10 border border-white/15 rounded-[18px] px-6 py-4 shrink-0 backdrop-blur-md">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1">
                Tiến độ đánh giá
              </p>
              <p className="text-2xl font-black text-white">
                {reviewedCount} <span className="text-white/50 text-sm font-semibold">/ {events.length} sự kiện</span>
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Review Form */}
          <div className="lg:col-span-8 bg-white rounded-[24px] p-6 sm:p-8 shadow-sm border border-slate-200/80">
            {/* Custom Dropdown to Select Event */}
            <div ref={dropdownRef} className="relative mb-7">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                Chọn sự kiện đã tham gia
              </label>
              <button
                type="button"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className={`w-full bg-slate-50/80 border px-4 py-3 rounded-[14px] flex items-center justify-between gap-3 font-bold text-slate-800 text-sm transition-all cursor-pointer ${
                  dropdownOpen
                    ? 'border-indigo-500 ring-2 ring-indigo-500/10 bg-white'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="truncate">{selectedEvent ? selectedEvent.eventTitle : 'Chọn sự kiện...'}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {isAlreadyReviewed && (
                    <span className="inline-flex items-center gap-1 text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      Đã đánh giá
                    </span>
                  )}
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${dropdownOpen ? 'rotate-180 text-indigo-600' : ''}`} />
                </div>
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 right-0 z-30 mt-2 bg-white rounded-[16px] border border-slate-200/90 shadow-[0_12px_36px_rgba(15,23,42,0.12)] overflow-hidden p-1.5 max-h-64 overflow-y-auto">
                  {events.map((evt) => {
                    const isSelected = selectedEvent?.eventId === evt.eventId;
                    const isReviewed = pastReviews.some(r => r.eventId === evt.eventId);
                    return (
                      <button
                        key={evt.id || evt.eventId}
                        type="button"
                        onClick={() => {
                          handleEventChange(evt);
                          setDropdownOpen(false);
                        }}
                        className={`w-full px-3.5 py-2.5 rounded-[10px] text-left text-[13px] transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-50 text-indigo-700 font-bold'
                            : 'text-slate-700 font-medium hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{evt.eventTitle}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          {isReviewed && (
                            <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md font-bold">
                              Đã đánh giá
                            </span>
                          )}
                          {isSelected && <Check className="w-4 h-4 text-indigo-600" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Rating Picker */}
              <div className="bg-slate-50/80 border border-slate-100 rounded-[18px] py-6 px-4 text-center">
                <h2 className="text-base font-bold text-slate-800 mb-3">Đánh giá chung</h2>
                <div
                  className="inline-flex justify-center gap-2 mb-3"
                  onMouseLeave={() => setHoveredRating(0)}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoveredRating(star)}
                      aria-label={`Đánh giá ${star} sao`}
                      className={`p-1 transition-transform duration-150 hover:scale-110 cursor-pointer ${
                        star <= displayRating ? 'text-amber-400' : 'text-slate-200'
                      }`}
                    >
                      <Star className={`w-9 h-9 ${star <= displayRating ? 'fill-current' : ''}`} />
                    </button>
                  ))}
                </div>
                <p className="text-indigo-600 font-bold text-sm">
                  {RATING_LABELS[displayRating]}
                </p>
                {isAlreadyReviewed && (
                  <p className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-[10px] border border-emerald-200/80">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Bạn đã đánh giá sự kiện này — gửi lại sẽ cập nhật đánh giá trước đó.
                  </p>
                )}
              </div>

              {/* Text Feedback */}
              <div className="space-y-5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Điều bạn thích nhất <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    value={likeText}
                    onChange={(e) => setLikeText(e.target.value)}
                    required
                    placeholder="Kể cho chúng tôi về khoảnh khắc ấn tượng nhất của bạn..."
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-[14px] p-4 min-h-[120px] text-sm text-slate-700 font-medium placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Góp ý cải thiện
                  </label>
                  <textarea
                    value={improveText}
                    onChange={(e) => setImproveText(e.target.value)}
                    placeholder="Điều gì có thể làm tốt hơn trong lần tới?"
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-[14px] p-4 min-h-[110px] text-sm text-slate-700 font-medium placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all outline-none resize-none"
                  />
                </div>

                <div className="pt-1">
                  <button
                    disabled={submitting}
                    type="submit"
                    className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-60 text-white py-3.5 rounded-[14px] font-bold text-sm shadow-md shadow-indigo-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : isAlreadyReviewed ? (
                      'Cập nhật đánh giá'
                    ) : (
                      'Gửi đánh giá của tôi'
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Right Column: Info Cards */}
          <div className="lg:col-span-4 space-y-5">
            {/* Gratitude Card */}
            <div className="bg-gradient-to-br from-indigo-50/80 via-white to-purple-50/50 rounded-[24px] p-6 border border-indigo-100 shadow-sm space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-600 text-white rounded-[12px] flex items-center justify-center shrink-0 shadow-sm">
                  <Heart className="w-5 h-5 fill-current" />
                </div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight">
                  Lời cảm ơn từ Ban Tổ Chức
                </h3>
              </div>
              <p className="text-[13px] font-medium text-slate-600 leading-relaxed">
                Ý kiến của bạn là chìa khóa để chúng tôi kiến tạo những trải nghiệm đẳng cấp hơn. Mỗi phản hồi đều được ban tổ chức trân trọng và lắng nghe.
              </p>
            </div>

            {/* Tip Card */}
            <div className="bg-white rounded-[24px] p-6 border border-slate-200/80 shadow-sm space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-[12px] flex items-center justify-center shrink-0">
                  <Lightbulb className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight">
                  Quy trình đóng góp
                </h3>
              </div>
              <p className="text-[13px] font-medium text-slate-600 leading-relaxed">
                Đánh giá của bạn sẽ được gửi thẳng đến ban quản trị sự kiện để tối ưu hóa khâu tổ chức, âm thanh, ánh sáng và trải nghiệm khách mời.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AttendeeReviewPage;
