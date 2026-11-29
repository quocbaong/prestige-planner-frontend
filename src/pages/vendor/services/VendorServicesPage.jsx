import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { eventService } from '@/services/events/eventService';
import { useAuth } from '@/stores/useAuth';
import { LEAD_TIME_PRESETS } from '@/lib/leadTimeHelper';
import { createPortal } from 'react-dom';
import StatCard from '@/components/ui/StatCard';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';
import {
  BriefcaseBusiness,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  Edit3,
  Trash2,
  Power,
  Star,
  Users,
  Calendar,
  Layers,
  ArrowUpDown,
  Tag,
  DollarSign,
  ShieldCheck,
  FileText,
  X,
  ChevronDown,
  Info,
  Check,
  TrendingUp,
  Image as ImageIcon,
  Upload,
  MessageSquare,
  ShoppingBag,
  MapPin,
  Phone,
  Volume2,
  Newspaper,
  Handshake,
  Send
} from 'lucide-react';
import toast from 'react-hot-toast';

// Danh mục dịch vụ chuẩn theo mô hình Sàn giao dịch dịch vụ sự kiện
const CATEGORIES = [
  { id: 'all', name: 'Tất cả danh mục', icon: Layers, count: 6 },
  { id: 'sound_light', name: 'Âm thanh & Ánh sáng', icon: Volume2, count: 2 },
  { id: 'stage_decor', name: 'Sân khấu & Trang trí', icon: Layers, count: 1 },
  { id: 'mc_host', name: 'MC & Hoạt náo', icon: Users, count: 1 },
  { id: 'media_photo', name: 'Quay phim & Chụp ảnh', icon: ImageIcon, count: 1 },
  { id: 'catering', name: 'Tiệc & Ẩm thực', icon: Tag, count: 1 },
  { id: 'equipment', name: 'Màn hình LED & Thiết bị', icon: BriefcaseBusiness, count: 0 },
];

export const STANDARD_PRICE_UNITS = [
  { value: 'gói trọn gói', label: 'gói trọn gói (Trọn gói dịch vụ)' },
  { value: 'buổi', label: 'buổi (Theo ca / buổi biểu diễn)' },
  { value: 'ngày', label: 'ngày (Theo ngày làm việc)' },
  { value: 'giờ', label: 'giờ (Theo giờ phục vụ)' },
  { value: 'người', label: 'người (Theo đầu người / khách)' },
  { value: 'suất', label: 'suất (Theo suất ăn / teabreak)' },
  { value: 'm²', label: 'm² (Theo mét vuông LED / Sân khấu)' },
  { value: 'bộ', label: 'bộ (Theo bộ thiết bị)' },
  { value: 'chiếc', label: 'chiếc (Theo cái / chiếc lẻ)' },
  { value: 'custom', label: 'Khác... (Nhập tùy chỉnh)' },
];

const statusStyles = {
  DRAFT: {
    label: 'Bản nháp',
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-400'
  },
  ACTIVE: {
    label: 'Đang hoạt động',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500'
  },
  PENDING: {
    label: 'Chờ duyệt sàn',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500'
  },
  PAUSED: {
    label: 'Tạm ngưng nhận lịch',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400'
  },
  REVISION: {
    label: 'Cần bổ sung thông tin',
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    dot: 'bg-orange-500'
  },
  REJECTED: {
    label: 'Từ chối duyệt',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500'
  }
};

const VendorServicesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeMainTab, setActiveMainTab] = useState('my_services'); // 'my_services' | 'market_requests'
  const [services, setServices] = useState([]);
  const [marketRequests, setMarketRequests] = useState([]);
  const [selectedRequestForProposal, setSelectedRequestForProposal] = useState(null);
  const [isSubmittingProposal, setIsSubmittingProposal] = useState(false);
  const [proposalForm, setProposalForm] = useState({
    proposedPrice: '',
    depositAmount: '',
    scopeOfWork: '',
    linkedServiceId: '',
    notes: '',
  });

  const [isLoading, setIsLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');

  const loadServices = useCallback(async () => {
    try {
      setIsLoading(true);
      const [list, reqs] = await Promise.all([
        marketplaceService.getVendorServices(statusFilter, user?.id),
        marketplaceService.getServiceRequests()
      ]);
      const localReviews = typeof window !== 'undefined'
        ? JSON.parse(localStorage.getItem('vendor_service_reviews') || '[]')
        : [];
      const raw = Array.isArray(list) ? list : [];
      const updated = raw.map((srv) => {
        const matching = localReviews.filter((r) => r.serviceId === srv.id);
        if (matching.length > 0) {
          const totalRating = matching.reduce((sum, r) => sum + (Number(r.rating) || 5), 0);
          const computedAvg = Number((totalRating / matching.length).toFixed(1));
          return {
            ...srv,
            rating: computedAvg,
            reviewCount: Math.max(srv.reviewCount || 0, matching.length)
          };
        }
        return srv;
      });
      setServices(updated);
      setMarketRequests(Array.isArray(reqs) ? reqs : []);
    } catch (err) {
      console.error('Failed to load vendor services:', err);
      toast.error('Không thể tải danh sách dịch vụ của bạn');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, user?.id]);

  useEffect(() => {
    loadServices();
    const unsubServices = marketplaceService.subscribe(() => loadServices());
    const unsubRequests = marketplaceService.subscribeRequests(() => loadServices());
    const unsubProposals = marketplaceService.subscribeProposals(() => loadServices());
    return () => {
      unsubServices();
      unsubRequests();
      unsubProposals();
    };
  }, [loadServices]);

  // Handlers for Reverse Marketplace / RFP Proposals
  const handleOpenProposalModal = (req) => {
    setSelectedRequestForProposal(req);
    const estPrice = req.budget || '';
    setProposalForm({
      proposedPrice: estPrice,
      depositAmount: estPrice ? Math.round(Number(estPrice) * 0.3) : '',
      scopeOfWork: '',
      linkedServiceId: '',
      notes: '',
    });
  };

  const handleSubmitProposal = async (e) => {
    e.preventDefault();
    if (!proposalForm.proposedPrice || Number(proposalForm.proposedPrice) <= 0) {
      toast.error('Vui lòng nhập giá chào thầu hợp lệ');
      return;
    }
    if (!proposalForm.scopeOfWork.trim()) {
      toast.error('Vui lòng mô tả phương án và thiết bị/dịch vụ bạn sẽ cung cấp');
      return;
    }

    try {
      setIsSubmittingProposal(true);
      await marketplaceService.submitProposal({
        requestId: selectedRequestForProposal.id,
        vendorId: user?.id || 'VEN-001',
        vendorName: user?.fullName || 'Đối Tác Cung Cấp Uy Tín',
        vendorPhone: user?.phone || '0987654321',
        vendorEmail: user?.email || 'vendor@prestige.vn',
        vendorAvatar: user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
        vendorRating: 5.0,
        proposedPrice: Number(proposalForm.proposedPrice),
        depositAmount: Number(proposalForm.depositAmount) || Math.round(Number(proposalForm.proposedPrice) * 0.3),
        scopeOfWork: proposalForm.scopeOfWork.trim(),
        serviceId: proposalForm.linkedServiceId || null,
      });

      toast.success(`🎉 Đã gửi báo giá tới Nhà tổ chức ${selectedRequestForProposal.organizerName} thành công!`);
      setSelectedRequestForProposal(null);
      await loadServices();
    } catch (err) {
      toast.error(err?.message || 'Có lỗi khi gửi báo giá');
    } finally {
      setIsSubmittingProposal(false);
    }
  };

  const handleChatWithOrganizer = (req) => {
    const navState = {
      rfp: { requestId: req.id },
      initialMessage: `Chào ${req.organizerName}, tôi là đại diện của ${user?.fullName || 'Nhà cung cấp'}. Chúng tôi đã xem bài đăng tìm kiếm "${req.title}" cho sự kiện "${req.eventName}" và muốn trao đổi tư vấn giải pháp chi tiết cho sự kiện của bạn.`
    };
    navigate('/vendor/chat', { state: navState });
  };

  // Modals
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [selectedDetailService, setSelectedDetailService] = useState(null);
  const [editingService, setEditingService] = useState(null);
  const [vendorServiceReviews, setVendorServiceReviews] = useState([]);
  const [isLoadingVendorReviews, setIsLoadingVendorReviews] = useState(false);

  useEffect(() => {
    if (selectedDetailService?.id) {
      setIsLoadingVendorReviews(true);
      marketplaceService
        .getServiceReviews(selectedDetailService.id)
        .then((res) => setVendorServiceReviews(Array.isArray(res) ? res : []))
        .catch(() => setVendorServiceReviews([]))
        .finally(() => setIsLoadingVendorReviews(false));
    } else {
      setVendorServiceReviews([]);
    }
  }, [selectedDetailService?.id]);

  // Form State cho "Gửi đăng ký dịch vụ"
  const [formData, setFormData] = useState({
    name: '',
    categoryId: 'sound_light',
    price: '',
    priceUnit: 'gói trọn gói',
    customPriceUnit: '',
    depositRate: 30,
    leadTime: '2 giờ trước sự kiện',
    capacity: '100 - 300 khách',
    description: '',
    imageUrl: '',
    includedItemsInput: '',
    cancellationPolicy: 'Hoàn 100% cọc trước 7 ngày, hoàn 50% trước 3 ngày, không hoàn sau 48h.'
  });

  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const handleImageFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chỉ chọn tệp hình ảnh (JPG, PNG, WEBP...)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Dung lượng ảnh không được vượt quá 5MB');
      return;
    }

    setImageFile(file);
    const preview = URL.createObjectURL(file);
    setImagePreviewUrl(preview);
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    if (imagePreviewUrl && imagePreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setImagePreviewUrl('');
  };

  // Filtered & Sorted Services
  const filteredServices = useMemo(() => {
    return services
      .filter((s) => {
        const matchCategory = selectedCategory === 'all' || s.categoryId === selectedCategory;
        const matchStatus = statusFilter === 'ALL' || s.status === statusFilter;
        const query = searchQuery.trim().toLowerCase();
        const matchSearch =
          !query ||
          s.name?.toLowerCase().includes(query) ||
          s.categoryName?.toLowerCase().includes(query) ||
          s.description?.toLowerCase().includes(query);
        return matchCategory && matchStatus && matchSearch;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'bookings') return (b.bookingsCount || 0) - (a.bookingsCount || 0);
        if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
        return 0; // default newest
      });
  }, [services, selectedCategory, statusFilter, searchQuery, sortBy]);

  // Thống kê nhanh
  const stats = useMemo(() => {
    const total = services.length;
    const active = services.filter((s) => s.status === 'ACTIVE').length;
    const pending = services.filter((s) => s.status === 'PENDING').length;
    const totalBookings = services.reduce((acc, curr) => acc + (curr.bookingsCount || 0), 0);
    return { total, active, pending, totalBookings };
  }, [services]);

  const formatVND = (price) => {
    if (!price && price !== 0) return '0 đ';
    return `${Number(price).toLocaleString('vi-VN')} đ`;
  };

  const filteredRequests = useMemo(() => {
    return marketRequests.filter((req) => {
      const matchCategory =
        selectedCategory === 'all' || req.category === selectedCategory;
      const query = searchQuery.trim().toLowerCase();
      const matchSearch =
        !query ||
        req.title?.toLowerCase().includes(query) ||
        req.eventName?.toLowerCase().includes(query) ||
        req.organizerName?.toLowerCase().includes(query) ||
        req.description?.toLowerCase().includes(query);
      return matchCategory && matchSearch;
    });
  }, [marketRequests, selectedCategory, searchQuery]);

  const openRequestsCount = useMemo(() => {
    return marketRequests.filter((r) => r.status === 'OPEN').length;
  }, [marketRequests]);

  // Hành động Bật/Tắt trạng thái nhận khách
  const handleToggleStatus = async (id) => {
    try {
      const updated = await marketplaceService.toggleStatus(id);
      if (updated) {
        toast.success(
          updated.status === 'ACTIVE'
            ? `Đã kích hoạt nhận lịch cho: ${updated.name}`
            : `Đã tạm dừng nhận lịch cho: ${updated.name}`
        );
        await loadServices();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Có lỗi khi cập nhật trạng thái');
    }
  };

  const [deleteServiceId, setDeleteServiceId] = useState(null);
  const [isDeletingService, setIsDeletingService] = useState(false);

  // Xóa dịch vụ
  const handleDeleteService = (id) => {
    setDeleteServiceId(id);
  };

  const confirmDeleteService = async () => {
    if (!deleteServiceId) return;
    try {
      setIsDeletingService(true);
      await marketplaceService.deleteService(deleteServiceId);
      toast.success('Đã xóa dịch vụ thành công');
      if (selectedDetailService?.id === deleteServiceId) setSelectedDetailService(null);
      setDeleteServiceId(null);
      await loadServices();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Có lỗi khi xóa dịch vụ');
    } finally {
      setIsDeletingService(false);
    }
  };

  // Xử lý gửi Form Đăng ký dịch vụ mới (Use Case: Gửi đăng ký dịch vụ)
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.price) {
      toast.error('Vui lòng nhập tên dịch vụ và giá niêm yết!');
      return;
    }

    const categoryObj = CATEGORIES.find((c) => c.id === formData.categoryId) || CATEGORIES[1];
    const itemsArray = formData.includedItemsInput
      ? formData.includedItemsInput
          .split('\n')
          .map((i) => i.trim())
          .filter(Boolean)
      : [];

    try {
      setIsUploading(true);
      let finalImageUrl = '';

      if (imageFile) {
        try {
          const uploadRes = await eventService.uploadEventMedia(imageFile);
          if (uploadRes?.data?.url) {
            finalImageUrl = eventService.resolveMediaUrl(uploadRes.data.url);
          }
        } catch (uploadErr) {
          console.warn('Upload to event-media failed, falling back to data URL:', uploadErr);
          finalImageUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => resolve('');
            reader.readAsDataURL(imageFile);
          });
        }
      }

      // Default category fallback image if no image provided
      if (!finalImageUrl) {
        const fallbackMap = {
          sound_light: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=800&q=80',
          stage_decor: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80',
          mc_host: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=800&q=80',
          media_photo: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
          catering: 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=800&q=80',
          equipment: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=800&q=80',
        };
        finalImageUrl = fallbackMap[formData.categoryId] || 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80';
      }

      const effectivePriceUnit = formData.priceUnit?.trim() || 'gói trọn gói';

      await marketplaceService.createService({
        name: formData.name,
        categoryId: formData.categoryId,
        categoryName: categoryObj.name,
        price: Number(formData.price),
        priceUnit: effectivePriceUnit,
        depositRate: Number(formData.depositRate),
        leadTime: formData.leadTime,
        capacity: formData.capacity,
        imageUrl: finalImageUrl,
        description: formData.description || 'Dịch vụ chất lượng cao được cung cấp bởi đối tác uy tín của Prestige Planner.',
        includedItems: itemsArray,
        cancellationPolicy: formData.cancellationPolicy,
        vendorId: user?.id || '44444444-4444-4444-4444-444444444444',
        vendorName: user?.fullName || 'Đối Tác Cung Cấp Vendor',
        vendorEmail: user?.email || 'vendor@prestigeplanner.com',
        vendorPhone: user?.phone || '0901 234 567',
        status: 'DRAFT',
      });

      setIsRegisterModalOpen(false);
      handleRemoveImage();
      toast.success('🎉 Đã lưu dịch vụ thành công (Bản nháp)! Hãy bấm "Gửi duyệt lên Sàn" khi bạn đã sẵn sàng.', {
        duration: 5000
      });
      await loadServices();

      // Reset Form
      setFormData({
        name: '',
        categoryId: 'sound_light',
        price: '',
        priceUnit: 'gói trọn gói',
        customPriceUnit: '',
        depositRate: 30,
        leadTime: '2 giờ trước sự kiện',
        capacity: '100 - 300 khách',
        description: '',
        imageUrl: '',
        includedItemsInput: '',
        cancellationPolicy: 'Hoàn 100% cọc trước 7 ngày, hoàn 50% trước 3 ngày, không hoàn sau 48h.'
      });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Có lỗi khi gửi hồ sơ đăng ký');
    } finally {
      setIsUploading(false);
    }
  };

  // Xử lý cập nhật dịch vụ khi Edit
  const handleUpdateService = async (e) => {
    e.preventDefault();
    if (!editingService) return;

    try {
      await marketplaceService.updateService(editingService.id, editingService);
      setEditingService(null);
      toast.success('Đã cập nhật thông tin dịch vụ thành công!');
      await loadServices();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Có lỗi khi cập nhật dịch vụ');
    }
  };

  // Gửi dịch vụ lên sàn cho Admin duyệt
  const handleSendToAdmin = async (service, e) => {
    if (e) e.stopPropagation();
    try {
      await marketplaceService.updateService(service.id, { status: 'PENDING' });
      toast.success(`🎉 Đã gửi hồ sơ dịch vụ "${service.name}" lên Ban Quản Trị Sàn để kiểm duyệt!`, {
        duration: 4500
      });
      await loadServices();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Có lỗi khi gửi duyệt dịch vụ');
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header Banner */}
      <section className="relative overflow-hidden rounded-[32px] border border-blue-500/20 bg-gradient-to-r from-blue-700 via-indigo-600 to-indigo-800 p-6 text-white shadow-xl shadow-indigo-500/10 sm:p-8">
        <div className="absolute -right-12 -top-12 h-64 w-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl text-white">
              Quản lý danh mục & dịch vụ cung cấp
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-blue-100/90 sm:text-base">
              Theo dõi tình trạng phê duyệt, tối ưu danh mục dịch vụ, quy định gói giá và gửi yêu cầu đăng ký dịch vụ mới tới ban quản trị sàn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setIsRegisterModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-indigo-700 shadow-lg shadow-indigo-950/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-50 active:translate-y-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Đăng ký dịch vụ mới
            </button>
          </div>
        </div>
      </section>

      {/* 2. Thống kê tổng quan dạng StatCards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Tổng gói dịch vụ"
          value={stats.total}
          icon={Layers}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />
        <StatCard
          title="Đang hoạt động"
          value={stats.active}
          icon={CheckCircle2}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          valueColor="text-emerald-600"
        />
        <StatCard
          title="Chờ duyệt sàn"
          value={stats.pending}
          icon={Clock}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
          valueColor="text-amber-600"
        />
        <StatCard
          title="Tổng lượt đặt"
          value={stats.totalBookings}
          icon={ShoppingBag}
          iconBg="bg-sky-50"
          iconColor="text-sky-600"
          valueColor="text-sky-600"
        />
      </section>

      {/* 3. Main Tabs Navigation: Gói dịch vụ của tôi vs Bảng tin nhu cầu Organizer */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="inline-flex rounded-2xl bg-slate-100 p-1.5 border border-slate-200/60 shadow-inner">
          <button
            onClick={() => setActiveMainTab('my_services')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all duration-200 cursor-pointer ${
              activeMainTab === 'my_services'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BriefcaseBusiness className="h-4 w-4 text-indigo-600" />
            <span>Gói dịch vụ của tôi</span>
            <span
              className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                activeMainTab === 'my_services'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {services.length}
            </span>
          </button>

          <button
            onClick={() => setActiveMainTab('market_requests')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all duration-200 cursor-pointer ${
              activeMainTab === 'market_requests'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Newspaper className="h-4 w-4 text-amber-500" />
            <span>Bảng tin nhu cầu từ Nhà tổ chức</span>
            {openRequestsCount > 0 && (
              <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                {openRequestsCount} mới
              </span>
            )}
          </button>
        </div>
      </div>

      {activeMainTab === 'my_services' && (
        <>
          {/* 4. Bộ lọc, tìm kiếm và phân loại danh mục */}
          <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            {/* Tìm kiếm */}
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm theo tên dịch vụ, hạng mục, từ khóa..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10"
              />
            </div>

            {/* Lọc danh mục, trạng thái & Sắp xếp */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Lọc danh mục */}
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <Layers className="h-3.5 w-3.5 text-slate-500" />
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Lọc trạng thái */}
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <Filter className="h-3.5 w-3.5 text-slate-500" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="DRAFT">Bản nháp (Chưa gửi duyệt)</option>
                  <option value="PENDING">Chờ kiểm duyệt</option>
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="PAUSED">Tạm ngưng</option>
                </select>
              </div>

              {/* Sắp xếp */}
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  <option value="newest">Mới cập nhật</option>
                  <option value="bookings">Lượt đặt nhiều nhất</option>
                  <option value="rating">Đánh giá cao nhất</option>
                  <option value="price_asc">Giá: Thấp đến cao</option>
                  <option value="price_desc">Giá: Cao đến thấp</option>
                </select>
              </div>
            </div>
          </section>

      {/* 3. Danh sách các gói dịch vụ (Grid Cards) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800">Danh sách gói dịch vụ</h2>
          <span className="text-xs font-medium text-slate-500">
            Hiển thị {filteredServices.length} trên tổng {services.length} dịch vụ
          </span>
        </div>

        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {filteredServices.map((service) => {
          const statusInfo = statusStyles[service.status] || statusStyles.ACTIVE;
          const isPaused = service.status === 'PAUSED';

          return (
            <div
              key={service.id}
              className={`group flex flex-col justify-between overflow-hidden rounded-[28px] border bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/50 ${
                isPaused ? 'border-slate-200 opacity-80' : 'border-slate-200'
              }`}
            >
              {/* Ảnh & Badges */}
              <div className="relative h-52 w-full overflow-hidden bg-slate-100">
                <img
                  src={service.imageUrl}
                  alt={service.name}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  onError={(e) => {
                    e.target.src = 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

                {/* Badge Danh mục */}
                <div className="absolute left-4 top-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-slate-800 shadow-sm backdrop-blur-md">
                    <Tag className="h-3 w-3 text-primary" />
                    {service.categoryName}
                  </span>
                </div>

                {/* Badge Trạng thái */}
                <div className="absolute right-4 top-4">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-md ${statusInfo.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dot}`} />
                    {statusInfo.label}
                  </span>
                </div>

                {/* Giá tiền nổi bật ở góc ảnh */}
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
                  <div>
                    <span className="text-xs text-white/80">Giá niêm yết:</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-xl font-black tracking-tight">
                        {(service.price || 0).toLocaleString('vi-VN')} đ
                      </span>
                      <span className="text-xs text-white/80">/ {service.priceUnit}</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/40 px-2 py-1 text-right text-[11px] font-medium backdrop-blur-sm">
                    Cọc {service.depositRate}%
                  </div>
                </div>
              </div>

              {/* Thông tin chi tiết dịch vụ */}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono font-medium">{service.id}</span>
                  <div className="flex items-center gap-1 text-amber-500 font-bold">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span>{service.rating}</span>
                    <span className="font-normal text-slate-400">({service.reviewCount || 0}) đánh giá</span>
                  </div>
                </div>

                <h3 className="mt-2 line-clamp-2 text-base font-bold text-slate-900 group-hover:text-primary transition-colors">
                  {service.name}
                </h3>

                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {service.description}
                </p>

                {/* Điểm nổi bật & Thông số */}
                <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Quy mô phục vụ:</span>
                    <span className="font-semibold text-slate-800">{service.capacity}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Chuẩn bị trước:</span>
                    <span className="font-semibold text-slate-800">{service.leadTime}</span>
                  </div>
                </div>

                {/* Hạng mục nổi bật */}
                {(() => {
                  const validItems = (service.includedItems || []).filter(
                    (i) => i !== 'Bàn giao đúng giờ' && i !== 'Hỗ trợ kỹ thuật trực tiếp'
                  );
                  if (validItems.length === 0) return null;
                  return (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {validItems.slice(0, 2).map((item, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50/60 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                        >
                          <Check className="h-3 w-3 text-indigo-500" />
                          <span className="line-clamp-1">{item}</span>
                        </span>
                      ))}
                      {validItems.length > 2 && (
                        <span className="rounded-lg bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          +{validItems.length - 2} mục khác
                        </span>
                      )}
                    </div>
                  );
                })()}

                {/* Thống kê đơn hàng & Phản hồi Admin */}
                <div className="mt-auto pt-3">
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>Lượt đặt: <strong className="text-slate-800">{service.bookingsCount}</strong></span>
                    <span>Doanh thu: <strong className="text-emerald-600">{(service.revenue || 0).toLocaleString('vi-VN')} đ</strong></span>
                  </div>

                  {/* Admin Feedback Notice */}
                  {service.revisionReason && (
                    <div className="mt-2.5 rounded-xl bg-orange-50 border border-orange-200 p-2 text-xs text-orange-800 flex items-start gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-orange-600 mt-0.5" />
                      <span className="line-clamp-2"><strong>Yêu cầu từ Admin:</strong> {service.revisionReason}</span>
                    </div>
                  )}
                  {service.rejectionReason && (
                    <div className="mt-2.5 rounded-xl bg-rose-50 border border-rose-200 p-2 text-xs text-rose-800 flex items-start gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600 mt-0.5" />
                      <span className="line-clamp-2"><strong>Lý do từ chối:</strong> {service.rejectionReason}</span>
                    </div>
                  )}
                  {service.adminNote && service.status === 'ACTIVE' && (
                    <div className="mt-2.5 rounded-xl bg-emerald-50 border border-emerald-200 p-2 text-xs text-emerald-800 flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="truncate"><strong>Admin duyệt:</strong> {service.adminNote}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="border-t border-slate-100 bg-slate-50/70 p-3 sm:p-3.5">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDetailService(service)}
                    className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 px-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer shadow-2xs"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Xem chi tiết</span>
                  </button>

                  {service.status === 'DRAFT' && (
                    <button
                      type="button"
                      onClick={(e) => handleSendToAdmin(service, e)}
                      className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm shadow-indigo-600/20 transition active:scale-95 cursor-pointer shrink-0"
                      title="Gửi hồ sơ lên Sàn để Admin kiểm duyệt"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Gửi duyệt</span>
                    </button>
                  )}

                  {service.status === 'REVISION' && (
                    <button
                      type="button"
                      onClick={(e) => handleSendToAdmin(service, e)}
                      className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-sm shadow-orange-600/20 transition active:scale-95 cursor-pointer shrink-0"
                      title="Gửi lại hồ sơ đã bổ sung cho Admin"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Duyệt lại</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setEditingService({ ...service })}
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-primary cursor-pointer shadow-2xs shrink-0"
                    title="Chỉnh sửa dịch vụ"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleStatus(service.id)}
                    className={`rounded-xl border p-2 transition cursor-pointer shadow-2xs shrink-0 ${
                      isPaused
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-amber-600'
                    }`}
                    title={isPaused ? 'Kích hoạt nhận khách' : 'Tạm dừng nhận khách'}
                  >
                    <Power className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteService(service.id)}
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer shadow-2xs shrink-0"
                    title="Xóa dịch vụ"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        </div>
      </section>

      {/* Khi không tìm thấy dịch vụ nào */}
      {filteredServices.length === 0 && (
        <div className="rounded-[32px] border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Search className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-800">Không tìm thấy dịch vụ phù hợp</h3>
          <p className="mt-1 text-sm text-slate-500">
            Hãy thử thay đổi từ khóa tìm kiếm hoặc chọn danh mục khác.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setStatusFilter('ALL');
            }}
            className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      )}
        </>
      )}

      {/* ======================================================== */}
      {/* BẢNG TIN NHU CẦU TỪ NHÀ TỔ CHỨC (REVERSE MARKETPLACE) */}
      {/* ======================================================== */}
      {activeMainTab === 'market_requests' && (
        <div className="space-y-6">
          {/* Danh mục lọc & Tìm kiếm */}
          <section className="flex flex-col gap-3 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm bài đăng theo tên sự kiện, từ khóa, nhà tổ chức..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                <Layers className="h-3.5 w-3.5 text-slate-500" />
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Danh sách bài đăng nhu cầu */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">Danh sách yêu cầu tìm dịch vụ từ Nhà tổ chức</h2>
              <span className="text-xs font-medium text-slate-500">
                Hiển thị {filteredRequests.length} bài đăng
              </span>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="rounded-[32px] border border-dashed border-slate-300 bg-white p-12 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <Search className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-800">Chưa có bài đăng nhu cầu nào phù hợp</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Hãy thử đổi từ khóa tìm kiếm hoặc chọn danh mục khác.
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('all');
                  }}
                  className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                {filteredRequests.map((req) => {
                  const isOpen = req.status === 'OPEN';
                  return (
                    <div
                      key={req.id}
                      className="flex flex-col justify-between rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
                    >
                      <div className="space-y-4">
                        {/* Header Card: Category, Status, Date */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                            <Layers className="h-3 w-3" />
                            {req.categoryName || 'Dịch vụ sự kiện'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                isOpen
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${isOpen ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                              {isOpen ? 'Đang nhận báo giá' : req.status === 'FULFILLED' ? 'Đã chốt đối tác' : 'Đã đóng'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {new Date(req.createdAt).toLocaleDateString('vi-VN')}
                            </span>
                          </div>
                        </div>

                        {/* Tiêu đề bài đăng */}
                        <h3 className="text-lg font-bold text-slate-900 leading-snug">
                          {req.title}
                        </h3>

                        {/* Thông tin sự kiện & Nhà tổ chức */}
                        <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-2 text-xs text-slate-600">
                          <div className="flex items-center gap-2 font-medium text-slate-800">
                            <span className="font-bold text-slate-500">Sự kiện:</span>
                            <span className="truncate">{req.eventName}</span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 text-slate-400" />
                              {req.eventDate}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              <span className="truncate max-w-[200px]">{req.eventVenue}</span>
                            </span>
                            {req.expectedAttendees && (
                              <span className="inline-flex items-center gap-1">
                                <Users className="h-3.5 w-3.5 text-slate-400" />
                                {req.expectedAttendees} khách
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between border-t border-slate-200/60 pt-2">
                            <div className="flex items-center gap-2">
                              <img
                                src={req.organizerAvatar || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100'}
                                alt={req.organizerName}
                                className="h-5 w-5 rounded-full object-cover"
                              />
                              <span className="font-bold text-slate-700">{req.organizerName}</span>
                            </div>
                            {req.organizerPhone && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                <Phone className="h-3 w-3" />
                                {req.organizerPhone}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Mô tả chi tiết */}
                        <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                          {req.description}
                        </p>

                        {/* Danh mục thiết bị/hạng mục mong muốn */}
                        {req.requiredItems && req.requiredItems.length > 0 && (
                          <div>
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                              Hạng mục yêu cầu:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {req.requiredItems.map((item, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-50/70 border border-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                                >
                                  <Check className="h-3 w-3 text-indigo-500" />
                                  {item}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Ngân sách kỳ vọng & Báo giá đã nhận */}
                        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                          <div>
                            <span className="block text-[11px] text-slate-400">Ngân sách dự kiến:</span>
                            <span className="text-base font-black text-emerald-600">
                              {formatVND(req.budget)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="block text-[11px] text-slate-400">Số lượng báo giá:</span>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                              <FileText className="h-3.5 w-3.5 text-primary" />
                              {req.proposalsCount ?? req.proposalCount ?? 0} báo giá
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Nút hành động */}
                      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                        <button
                          type="button"
                          onClick={() => handleChatWithOrganizer(req)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition cursor-pointer"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-primary" />
                          Nhắn tin thương lượng
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenProposalModal(req)}
                          disabled={!isOpen}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition shadow-sm ${
                            isOpen
                              ? 'bg-primary text-white hover:bg-primary/95 shadow-primary/20 cursor-pointer'
                              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <Send className="h-3.5 w-3.5" />
                          {isOpen ? 'Gửi báo giá / Đề xuất' : 'Đã dừng nhận báo giá'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. MODAL: Gửi đăng ký dịch vụ mới (Use case: Gửi đăng ký dịch vụ) */}
      {/* ======================================================== */}
      {isRegisterModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
          <div className="relative flex w-full max-w-3xl max-h-[90vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Cố định */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-8 shrink-0">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-700">
                  <FileText className="h-3.5 w-3.5" />
                  Đăng ký dịch vụ mới
                </span>
                <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
                  Thêm gói dịch vụ mới
                </h2>
                <p className="text-xs text-slate-500">
                  Dịch vụ sẽ được lưu vào danh sách của bạn dưới dạng Bản nháp. Bạn có thể kiểm tra kỹ thông tin và chủ động bấm &quot;Gửi duyệt lên Sàn&quot; khi sẵn sàng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRegisterModalOpen(false)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form chứa Body cuộn và Footer cố định */}
            <form onSubmit={handleRegisterSubmit} className="flex flex-1 flex-col overflow-hidden">
              {/* Body cuộn */}
              <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 space-y-5">
                {/* Tên dịch vụ & Danh mục */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Tên gói dịch vụ <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Gói âm thanh biểu diễn ngoài trời 500 khách"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Danh mục dịch vụ sự kiện <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formData.categoryId}
                      onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    >
                      {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Bảng giá & Điều kiện cung cấp */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Giá niêm yết (VNĐ) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="VD: 15000000"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Đơn vị tính <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={
                        STANDARD_PRICE_UNITS.some((u) => u.value === formData.priceUnit && u.value !== 'custom')
                          ? formData.priceUnit
                          : 'custom'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'custom') {
                          setFormData((prev) => ({
                            ...prev,
                            priceUnit: prev.customPriceUnit || 'gói',
                          }));
                        } else {
                          setFormData((prev) => ({
                            ...prev,
                            priceUnit: val,
                            customPriceUnit: '',
                          }));
                        }
                      }}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10 cursor-pointer"
                    >
                      {STANDARD_PRICE_UNITS.map((unit) => (
                        <option key={unit.value} value={unit.value}>
                          {unit.label}
                        </option>
                      ))}
                    </select>
                    {(!STANDARD_PRICE_UNITS.some((u) => u.value === formData.priceUnit && u.value !== 'custom') ||
                      formData.priceUnit === 'custom') && (
                      <input
                        type="text"
                        required
                        placeholder="Nhập đơn vị tính (VD: chuyến, gian hàng, mét dài...)"
                        value={formData.customPriceUnit || (formData.priceUnit === 'custom' ? '' : formData.priceUnit)}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            priceUnit: e.target.value,
                            customPriceUnit: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Cọc tối thiểu (%)</label>
                    <input
                      type="number"
                      min="10"
                      max="100"
                      value={formData.depositRate}
                      onChange={(e) => setFormData({ ...formData, depositRate: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>
                </div>

                {/* Quy mô & Thời gian chuẩn bị */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Quy mô phục vụ</label>
                    <input
                      type="text"
                      placeholder="VD: 100 - 500 khách hoặc Sân khấu 50m²"
                      value={formData.capacity}
                      onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Thời gian chuẩn bị trước giờ G
                    </label>
                    <select
                      value={LEAD_TIME_PRESETS.some(p => p.value === formData.leadTime) ? formData.leadTime : (formData.leadTime ? 'custom' : '2 giờ trước sự kiện')}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val !== 'custom') {
                          setFormData({ ...formData, leadTime: val });
                        }
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10 cursor-pointer font-medium text-slate-800"
                    >
                      {LEAD_TIME_PRESETS.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                      <option value="custom">Tùy chỉnh khác...</option>
                    </select>

                    {/* Ô nhập tùy chỉnh nếu chọn khác preset */}
                    {!LEAD_TIME_PRESETS.some(p => p.value === formData.leadTime) && (
                      <input
                        type="text"
                        placeholder="VD: 5 giờ trước sự kiện"
                        value={formData.leadTime}
                        onChange={(e) => setFormData({ ...formData, leadTime: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm outline-none focus:border-primary focus:bg-white"
                      />
                    )}
                  </div>
                </div>

                {/* Chọn file ảnh đại diện dịch vụ */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">
                      Ảnh đại diện / Portfolio dịch vụ <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400">Chọn file JPG, PNG, WEBP (tối đa 5MB)</span>
                  </div>

                  {imagePreviewUrl ? (
                    <div className="relative rounded-2xl border border-slate-200 overflow-hidden bg-slate-50 p-2.5 group">
                      <div className="relative h-48 w-full rounded-xl overflow-hidden bg-slate-900/5">
                        <img
                          src={imagePreviewUrl}
                          alt="Xem trước ảnh dịch vụ"
                          className="h-full w-full object-cover rounded-xl"
                        />
                        <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                          <label
                            htmlFor="service-image-input"
                            className="px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-bold shadow cursor-pointer hover:bg-slate-100 transition flex items-center gap-1.5"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Đổi ảnh khác
                          </label>
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold shadow hover:bg-rose-700 transition flex items-center gap-1.5"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa ảnh
                          </button>
                        </div>
                      </div>
                      {imageFile && (
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-600 px-1">
                          <span className="truncate max-w-[250px] font-medium">{imageFile.name}</span>
                          <span className="text-slate-400 font-mono">{(imageFile.size / 1024 / 1024).toFixed(2)} MB</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <label
                      htmlFor="service-image-input"
                      className="relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/30 p-6 text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/60 transition group"
                    >
                      <div className="rounded-2xl bg-white p-3 text-indigo-600 shadow-sm group-hover:scale-110 transition-transform mb-2">
                        <Upload className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-bold text-slate-800">
                        Bấm để chọn ảnh từ máy tính hoặc thiết bị
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Ảnh chụp thực tế thiết bị, sân khấu, backdrop hoặc tiệc mẫu
                      </p>
                    </label>
                  )}

                  <input
                    id="service-image-input"
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileChange}
                    className="hidden"
                  />
                </div>

                {/* Mô tả chi tiết */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Mô tả tổng quan dịch vụ</label>
                  <textarea
                    rows={3}
                    placeholder="Giới thiệu điểm mạnh, kinh nghiệm thực hiện và tiêu chuẩn phục vụ..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full rounded-none border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                  />
                </div>

                {/* Các hạng mục bao gồm */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Hạng mục bàn giao / Thiết bị kèm theo (mỗi dòng 1 hạng mục)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="04 Loa Line Array RCF&#10;Bàn mixer Behringer X32&#10;02 Kỹ thuật viên sound engineer trực tiếp"
                    value={formData.includedItemsInput}
                    onChange={(e) => setFormData({ ...formData, includedItemsInput: e.target.value })}
                    className="w-full rounded-none border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                  />
                </div>

                {/* Chính sách hoàn hủy */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Chính sách hủy & hoàn cọc</label>
                  <input
                    type="text"
                    value={formData.cancellationPolicy}
                    onChange={(e) => setFormData({ ...formData, cancellationPolicy: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                  />
                </div>
              </div>

              {/* Footer Cố định */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/90 px-6 py-4 sm:px-8 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsRegisterModalOpen(false);
                    handleRemoveImage();
                  }}
                  className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="inline-flex items-center gap-2 rounded-2xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:bg-primary/95 transition-all disabled:opacity-60"
                >
                  {isUploading ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Đang xử lý tải ảnh...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Lưu dịch vụ (Bản nháp)
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* 6. MODAL: Xem chi tiết dịch vụ (Use case: Xem chi tiết dịch vụ) */}
      {/* ======================================================== */}
      {selectedDetailService && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
          <div className="relative flex w-full max-w-2xl max-h-[90vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Cố định */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-8 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-primary/10 px-3 py-0.5 text-xs font-bold text-primary">
                    {selectedDetailService.categoryName}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      statusStyles[selectedDetailService.status]?.badge
                    }`}
                  >
                    {statusStyles[selectedDetailService.status]?.label}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-black text-slate-900 sm:text-2xl">
                  {selectedDetailService.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailService(null)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body cuộn */}
            <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 space-y-5">
              <div className="flex items-center gap-6 text-sm text-slate-500">
                <div>
                  Giá: <strong className="text-lg font-bold text-slate-900">₫{selectedDetailService.price.toLocaleString('vi-VN')}</strong> / {selectedDetailService.priceUnit}
                </div>
                <div>
                  Đã đặt: <strong className="text-slate-800">{selectedDetailService.bookingsCount} lần</strong>
                </div>
                <div className="flex items-center gap-1 text-amber-500 font-bold">
                  <Star className="h-4 w-4 fill-current" />
                  <span>{selectedDetailService.rating}</span>
                  <span className="font-normal text-slate-400">({selectedDetailService.reviewCount || 0}) đánh giá</span>
                </div>
              </div>

              {/* Ảnh đại diện */}
              <div className="h-64 w-full overflow-hidden rounded-2xl bg-slate-100">
                <img
                  src={selectedDetailService.imageUrl}
                  alt={selectedDetailService.name}
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Nội dung chi tiết */}
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Mô tả dịch vụ
                  </h4>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">
                    {selectedDetailService.description}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Hạng mục chi tiết trong gói
                  </h4>
                  <ul className="mt-2 space-y-2">
                    {(selectedDetailService.includedItems || [])
                      .filter((i) => i !== 'Bàn giao đúng giờ' && i !== 'Hỗ trợ kỹ thuật trực tiếp')
                      .map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-2 gap-4 rounded-2xl bg-slate-50 p-4 text-xs">
                  <div>
                    <span className="text-slate-400">Thời gian chuẩn bị:</span>
                    <p className="mt-0.5 font-bold text-slate-800">{selectedDetailService.leadTime}</p>
                  </div>
                  <div>
                    <span className="text-slate-400">Chính sách hủy:</span>
                    <p className="mt-0.5 font-bold text-slate-800">{selectedDetailService.cancellationPolicy}</p>
                  </div>
                </div>

                {/* Đánh giá từ Nhà tổ chức */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      Đánh giá từ khách hàng ({vendorServiceReviews.length})
                    </h4>
                    {vendorServiceReviews.length > 0 && (
                      <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                        ⭐ {(vendorServiceReviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / vendorServiceReviews.length).toFixed(1)}
                      </span>
                    )}
                  </div>

                  {isLoadingVendorReviews ? (
                    <div className="text-center py-3 text-xs text-slate-400">Đang tải đánh giá...</div>
                  ) : vendorServiceReviews.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center">
                      <p className="text-xs text-slate-500">Chưa có đánh giá nào từ các Nhà tổ chức.</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {vendorServiceReviews.map((rev, idx) => (
                        <div
                          key={rev.id || idx}
                          className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="h-7 w-7 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold">
                                {(rev.organizerName || 'O').charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="text-xs font-bold text-slate-900">
                                  {rev.organizerName || 'Nhà tổ chức sự kiện'}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString('vi-VN') : ''}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`h-3 w-3 ${
                                    s <= (rev.rating || 5)
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          {rev.tags && (
                            <div className="flex flex-wrap gap-1">
                              {(Array.isArray(rev.tags) ? rev.tags : rev.tags.split(',')).map((t, tIdx) => {
                                const tagStr = t.trim();
                                if (!tagStr) return null;
                                return (
                                  <span
                                    key={tIdx}
                                    className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-medium"
                                  >
                                    ✓ {tagStr}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {rev.comment && (
                            <p className="text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100 italic leading-relaxed">
                              "{rev.comment}"
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Cố định */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/90 px-6 py-4 sm:px-8 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedDetailService(null)}
                className="rounded-2xl bg-white border border-slate-200 px-6 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                Đóng
              </button>
              {(selectedDetailService.status === 'DRAFT' || selectedDetailService.status === 'REVISION') && (
                <button
                  type="button"
                  onClick={() => {
                    const s = selectedDetailService;
                    setSelectedDetailService(null);
                    handleSendToAdmin(s);
                  }}
                  className="rounded-2xl bg-indigo-600 hover:bg-indigo-700 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 transition flex items-center gap-2"
                >
                  <Send className="h-4 w-4" />
                  {selectedDetailService.status === 'REVISION' ? 'Gửi Admin duyệt lại' : 'Gửi duyệt lên Sàn'}
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* 7. MODAL: Chỉnh sửa dịch vụ (Use case: Quản lý dịch vụ) */}
      {/* ======================================================== */}
      {editingService && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
          <div className="relative flex w-full max-w-2xl max-h-[90vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Cố định */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-8 shrink-0">
              <div>
                <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
                  Chỉnh sửa thông tin dịch vụ
                </h2>
                <p className="text-xs text-slate-500">
                  Cập nhật giá, quy mô và điều kiện cung cấp dịch vụ của bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form chứa Body cuộn và Footer cố định */}
            <form onSubmit={handleUpdateService} className="flex flex-1 flex-col overflow-hidden">
              {/* Body cuộn */}
              <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700">Tên dịch vụ</label>
                  <input
                    type="text"
                    required
                    value={editingService.name}
                    onChange={(e) => setEditingService({ ...editingService, name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-slate-700">Giá niêm yết (VNĐ)</label>
                    <input
                      type="number"
                      required
                      value={editingService.price}
                      onChange={(e) => setEditingService({ ...editingService, price: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700">Đơn vị tính</label>
                    <select
                      value={
                        STANDARD_PRICE_UNITS.some((u) => u.value === editingService.priceUnit && u.value !== 'custom')
                          ? editingService.priceUnit
                          : 'custom'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'custom') {
                          setEditingService({ ...editingService, priceUnit: 'gói' });
                        } else {
                          setEditingService({ ...editingService, priceUnit: val });
                        }
                      }}
                      className="mt-1 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary cursor-pointer"
                    >
                      {STANDARD_PRICE_UNITS.map((unit) => (
                        <option key={unit.value} value={unit.value}>
                          {unit.label}
                        </option>
                      ))}
                    </select>
                    {(!STANDARD_PRICE_UNITS.some((u) => u.value === editingService.priceUnit && u.value !== 'custom') ||
                      editingService.priceUnit === 'custom') && (
                      <input
                        type="text"
                        placeholder="Nhập đơn vị tính..."
                        value={editingService.priceUnit === 'custom' ? '' : editingService.priceUnit}
                        onChange={(e) => setEditingService({ ...editingService, priceUnit: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-primary"
                      />
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-slate-700">Trạng thái nhận khách</label>
                    <select
                      value={editingService.status}
                      onChange={(e) => setEditingService({ ...editingService, status: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                    >
                      <option value="ACTIVE">Đang hoạt động</option>
                      <option value="PAUSED">Tạm ngưng</option>
                      <option value="PENDING">Chờ kiểm duyệt</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700">Tỷ lệ cọc (%)</label>
                    <input
                      type="number"
                      value={editingService.depositRate}
                      onChange={(e) => setEditingService({ ...editingService, depositRate: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700">Mô tả dịch vụ</label>
                  <textarea
                    rows={3}
                    value={editingService.description}
                    onChange={(e) => setEditingService({ ...editingService, description: e.target.value })}
                    className="mt-1 w-full rounded-none border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Footer Cố định */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/90 px-6 py-4 sm:px-8 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingService(null)}
                  className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="rounded-2xl bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition-all"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL: Gửi báo giá / Đề xuất phương án cho bài đăng nhu cầu */}
      {/* ======================================================== */}
      {selectedRequestForProposal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
          <div className="relative flex w-full max-w-2xl max-h-[90vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-8 shrink-0">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-0.5 text-xs font-bold text-amber-700">
                  <Handshake className="h-3.5 w-3.5" />
                  Đấu thầu / Đề xuất dịch vụ sự kiện
                </span>
                <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
                  Gửi Báo Giá & Phương Án Cung Cấp
                </h2>
                <p className="text-xs text-slate-500">
                  Gửi giải pháp của bạn trực tiếp tới Nhà tổ chức <strong>{selectedRequestForProposal.organizerName}</strong> cho sự kiện "{selectedRequestForProposal.eventName}".
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequestForProposal(null)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmitProposal} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 space-y-5">
                {/* Tóm tắt yêu cầu từ Organizer */}
                <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50/70 to-indigo-50/70 p-4">
                  <p className="text-xs font-bold text-blue-900">
                    Bài đăng: {selectedRequestForProposal.title}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600 sm:grid-cols-3">
                    <div>
                      <span className="text-slate-400 block">Ngày sự kiện:</span>
                      <strong className="text-slate-700">{selectedRequestForProposal.eventDate}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Địa điểm:</span>
                      <strong className="text-slate-700 truncate block">{selectedRequestForProposal.eventVenue}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Ngân sách dự kiến:</span>
                      <strong className="text-emerald-700 font-bold">{formatVND(selectedRequestForProposal.budget)}</strong>
                    </div>
                  </div>
                </div>

                {/* Gói dịch vụ sẵn có đính kèm (nếu có) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Gói dịch vụ mẫu đính kèm (Tùy chọn)
                  </label>
                  <select
                    value={proposalForm.linkedServiceId}
                    onChange={(e) => {
                      const sId = e.target.value;
                      const matched = services.find((s) => s.id === sId);
                      setProposalForm((prev) => ({
                        ...prev,
                        linkedServiceId: sId,
                        proposedPrice: matched ? matched.price : prev.proposedPrice,
                        depositAmount: matched ? Math.round(matched.price * ((matched.depositRate || 30) / 100)) : prev.depositAmount,
                        scopeOfWork: matched ? `${matched.name}\nBao gồm: ${matched.includedItems?.join(', ') || ''}\n${matched.description}` : prev.scopeOfWork,
                      }));
                    }}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10 cursor-pointer"
                  >
                    <option value="">-- Tùy chỉnh thiết kế phương án mới theo yêu cầu --</option>
                    {services.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.name} — {formatVND(srv.price)} ({srv.categoryName})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-400">
                    Bạn có thể chọn một gói dịch vụ đang sẵn có của mình để tự động điền giá và nội dung, sau đó tùy chỉnh linh hoạt cho phù hợp với bài đăng.
                  </p>
                </div>

                {/* Giá chào thầu & Tiền cọc */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Giá chào thầu trọn gói (VNĐ) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step={50000}
                      placeholder="VD: 22000000"
                      value={proposalForm.proposedPrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        const num = Number(val);
                        setProposalForm((prev) => ({
                          ...prev,
                          proposedPrice: val,
                          depositAmount: val ? Math.round(num * 0.3) : '',
                        }));
                      }}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                    {proposalForm.proposedPrice ? (
                      <p className="text-[11px] font-bold text-emerald-600">
                        {formatVND(proposalForm.proposedPrice)}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Số tiền đặt cọc cam kết (VNĐ) (Thường là 30%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder="VD: 6600000"
                      value={proposalForm.depositAmount}
                      onChange={(e) => setProposalForm({ ...proposalForm, depositAmount: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                    {proposalForm.depositAmount ? (
                      <p className="text-[11px] font-bold text-slate-500">
                        Tương đương {proposalForm.proposedPrice ? Math.round((Number(proposalForm.depositAmount) / Number(proposalForm.proposedPrice)) * 100) : 30}% giá trị hợp đồng
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Phương án chi tiết & Thiết bị */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Mô tả phương án & Thiết bị cung cấp <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder="VD: - Cung cấp dàn Line Array 4 sub, 4 top&#10;- Màn hình LED P3 cabin nhôm đúc 6m x 3.5m hiển thị sắc nét&#10;- 4 Mic Shure ULX-D chính hãng&#10;- 2 Kỹ sư âm thanh & ánh sáng trực 8h-18h..."
                    value={proposalForm.scopeOfWork}
                    onChange={(e) => setProposalForm({ ...proposalForm, scopeOfWork: e.target.value })}
                    className="w-full rounded-none border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10 leading-relaxed"
                  />
                  <p className="text-[11px] text-slate-400">
                    Hãy nêu rõ giải pháp kỹ thuật, nhân sự túc trực và cam kết bàn giao đúng giờ để nâng cao tỷ lệ được Nhà tổ chức chọn thầu.
                  </p>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/90 px-6 py-4 sm:px-8 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedRequestForProposal(null)}
                  className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProposal}
                  className="inline-flex items-center gap-2 rounded-2xl bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition-all disabled:opacity-50"
                >
                  {isSubmittingProposal ? (
                    <>
                      <Clock className="h-4 w-4 animate-spin" />
                      Đang gửi đề xuất...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Gửi Báo Giá Ngay
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      <ConfirmActionModal
        isOpen={Boolean(deleteServiceId)}
        onClose={() => !isDeletingService && setDeleteServiceId(null)}
        onConfirm={confirmDeleteService}
        actionType="suspend"
        badgeText="Xác nhận xóa"
        title="Xóa dịch vụ"
        message="Bạn có chắc muốn xóa dịch vụ này khỏi danh sách quản lý?"
        description="Dịch vụ sẽ bị xóa vĩnh viễn khỏi danh mục cung cấp của bạn."
        confirmText="Xóa dịch vụ"
        isLoading={isDeletingService}
      />
    </div>
  );
};

export default VendorServicesPage;
