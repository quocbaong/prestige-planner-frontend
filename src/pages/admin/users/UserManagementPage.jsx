import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Users,
  Shield,
  Building2,
  UserCheck,
  UserX,
  Eye,
  Download,
  Phone,
  Mail,
  MapPin,
  Globe,
  Calendar,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  X,
  RefreshCw,
  FileCheck2,
  UserMinus,
  Briefcase
} from 'lucide-react';
import StatCard from '@/components/ui/StatCard';
import { userService } from '@/services/core/userService';
import { upgradeRequestService } from '@/services/core/upgradeRequestService';
import KycReviewSection from './components/KycReviewSection';
import KycDetailModal from './components/KycDetailModal';
import KycRejectModal from './components/KycRejectModal';
import RoleRevocationSection from './components/RoleRevocationSection';
import RoleRevocationDetailModal from './components/RoleRevocationDetailModal';
import { getApiErrorMessage, extractConflictBlockers } from './components/kycUtils';

const UserManagementPage = () => {
  const [activeTab, setActiveTab] = useState('users');

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [usersError, setUsersError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Modals state
  const [selectedUser, setSelectedUser] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [userToToggle, setUserToToggle] = useState(null);
  const [isToggleModalOpen, setIsToggleModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // KYC upgrade requests state
  const [kycRequests, setKycRequests] = useState([]);
  const [kycLoading, setKycLoading] = useState(true);
  const [kycRefreshing, setKycRefreshing] = useState(false);
  const [kycError, setKycError] = useState(null);
  const [kycStatusFilter, setKycStatusFilter] = useState('PENDING');
  const [kycPage, setKycPage] = useState(0);
  const [kycTotalPages, setKycTotalPages] = useState(1);
  const [kycTotalElements, setKycTotalElements] = useState(0);
  const [pendingKycCount, setPendingKycCount] = useState(0);

  const [selectedKycRequest, setSelectedKycRequest] = useState(null);
  const [isKycDetailOpen, setIsKycDetailOpen] = useState(false);
  const [kycDocumentLoading, setKycDocumentLoading] = useState(false);
  const [approvingKycId, setApprovingKycId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectingKyc, setRejectingKyc] = useState(false);

  // Role revocation requests state
  const [roleRevocations, setRoleRevocations] = useState([]);
  const [revocationLoading, setRevocationLoading] = useState(true);
  const [revocationRefreshing, setRevocationRefreshing] = useState(false);
  const [revocationError, setRevocationError] = useState(null);
  const [revocationStatusFilter, setRevocationStatusFilter] = useState('PENDING');
  const [revocationPage, setRevocationPage] = useState(0);
  const [revocationTotalPages, setRevocationTotalPages] = useState(1);
  const [revocationTotalElements, setRevocationTotalElements] = useState(0);
  const [pendingRevocationCount, setPendingRevocationCount] = useState(0);

  const [selectedRevocation, setSelectedRevocation] = useState(null);
  const [isRevocationDetailOpen, setIsRevocationDetailOpen] = useState(false);
  const [obligations, setObligations] = useState(null);
  const [obligationsLoading, setObligationsLoading] = useState(false);
  const [obligationsError, setObligationsError] = useState(null);
  const [approvingRevocationId, setApprovingRevocationId] = useState(null);
  const [revocationRejectTarget, setRevocationRejectTarget] = useState(null);
  const [isRevocationRejectOpen, setIsRevocationRejectOpen] = useState(false);
  const [rejectingRevocation, setRejectingRevocation] = useState(false);

  // Toast notification
  const [toast, setToast] = useState({ message: '', type: 'success', visible: false });

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, visible: true });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 3500);
  }, []);

  // Fetch users from API
  const fetchUsers = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setUsersError(null);

    try {
      const response = await userService.getUsers();
      const data = response?.data;
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      setUsers([]);
      setUsersError(getApiErrorMessage(err, 'Không thể tải danh sách người dùng.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchPendingKycCount = useCallback(async () => {
    try {
      const res = await upgradeRequestService.listUpgradeRequests({
        status: 'PENDING',
        page: 0,
        size: 1,
      });
      setPendingKycCount(res?.totalElements ?? 0);
    } catch {
      // Keep previous count if background count check fails
    }
  }, []);

  const fetchUpgradeRequests = useCallback(async (isSilent = false) => {
    if (!isSilent) setKycLoading(true);
    else setKycRefreshing(true);
    setKycError(null);

    try {
      const statusParam = kycStatusFilter === 'ALL' ? undefined : kycStatusFilter;
      const res = await upgradeRequestService.listUpgradeRequests({
        status: statusParam,
        page: kycPage,
        size: 10,
      });
      const content = Array.isArray(res?.content) ? res.content : [];
      setKycRequests(content);
      setKycTotalPages(res?.totalPages ?? 1);
      setKycTotalElements(res?.totalElements ?? content.length);
      if (kycStatusFilter === 'PENDING') {
        setPendingKycCount(res?.totalElements ?? content.length);
      } else {
        fetchPendingKycCount();
      }
    } catch (err) {
      setKycRequests([]);
      setKycTotalElements(0);
      setKycTotalPages(1);
      setKycError(getApiErrorMessage(err, 'Không thể tải danh sách hồ sơ nâng cấp.'));
    } finally {
      setKycLoading(false);
      setKycRefreshing(false);
    }
  }, [kycStatusFilter, kycPage, fetchPendingKycCount]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    fetchUpgradeRequests();
  }, [fetchUpgradeRequests]);

  const fetchPendingRevocationCount = useCallback(async () => {
    try {
      const res = await upgradeRequestService.listRoleRevocations({
        status: 'PENDING',
        page: 0,
        size: 1,
      });
      setPendingRevocationCount(res?.totalElements ?? 0);
    } catch {
      // Keep previous count if background count check fails
    }
  }, []);

  const fetchRoleRevocations = useCallback(async (isSilent = false) => {
    if (!isSilent) setRevocationLoading(true);
    else setRevocationRefreshing(true);
    setRevocationError(null);

    try {
      const statusParam = revocationStatusFilter === 'ALL' ? undefined : revocationStatusFilter;
      const res = await upgradeRequestService.listRoleRevocations({
        status: statusParam,
        page: revocationPage,
        size: 10,
      });
      const content = Array.isArray(res?.content) ? res.content : [];
      setRoleRevocations(content);
      setRevocationTotalPages(res?.totalPages ?? 1);
      setRevocationTotalElements(res?.totalElements ?? content.length);
      if (revocationStatusFilter === 'PENDING') {
        setPendingRevocationCount(res?.totalElements ?? content.length);
      } else {
        fetchPendingRevocationCount();
      }
    } catch (err) {
      setRoleRevocations([]);
      setRevocationTotalElements(0);
      setRevocationTotalPages(1);
      setRevocationError(getApiErrorMessage(err, 'Không thể tải danh sách yêu cầu từ bỏ vai trò.'));
    } finally {
      setRevocationLoading(false);
      setRevocationRefreshing(false);
    }
  }, [revocationStatusFilter, revocationPage, fetchPendingRevocationCount]);

  useEffect(() => {
    fetchRoleRevocations();
  }, [fetchRoleRevocations]);

  // Statistics calculations
  const stats = useMemo(() => {
    const nonAdminUsers = users.filter(u => u.role !== 'ADMIN');
    const total = nonAdminUsers.length;
    const organizers = nonAdminUsers.filter(u => u.role === 'ORGANIZER').length;
    const vendors = nonAdminUsers.filter(u => u.role === 'VENDOR').length;
    const attendees = nonAdminUsers.filter(u => u.role === 'ATTENDEE').length;
    const verified = nonAdminUsers.filter(u => u.isVerified || u.verified).length;
    const locked = nonAdminUsers.filter(u => u.status === 'LOCKED').length;

    return {
      total,
      organizers,
      vendors,
      attendees,
      verified,
      locked
    };
  }, [users]);

  // Filter & Search Logic
  const filteredUsers = useMemo(() => {
    return users
      .filter(user => user.role !== 'ADMIN')
      .filter(user => {
        const query = searchTerm.toLowerCase().trim();
        const matchesSearch =
          !query ||
          user.fullName?.toLowerCase().includes(query) ||
          user.email?.toLowerCase().includes(query) ||
          user.phone?.includes(query) ||
          user.address?.toLowerCase().includes(query) ||
          user.website?.toLowerCase().includes(query);

        const matchesRole =
          selectedRole === 'ALL' || user.role === selectedRole;

        const isUserVerified = Boolean(user.isVerified ?? user.verified);
        const matchesStatus =
          selectedStatus === 'ALL' ||
          (selectedStatus === 'VERIFIED' && isUserVerified) ||
          (selectedStatus === 'UNVERIFIED' && !isUserVerified) ||
          (selectedStatus === 'LOCKED' && user.status === 'LOCKED') ||
          (selectedStatus === 'ACTIVE' && user.status !== 'LOCKED');

        return matchesSearch && matchesRole && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === 'name') {
          return (a.fullName || '').localeCompare(b.fullName || '');
        }
        if (sortBy === 'oldest') {
          return new Date(a.createdAt || a.updatedAt || a.joinedDate || 0) - new Date(b.createdAt || b.updatedAt || b.joinedDate || 0);
        }
        // Default newest
        return new Date(b.createdAt || b.updatedAt || b.joinedDate || 0) - new Date(a.createdAt || a.updatedAt || a.joinedDate || 0);
      });
  }, [users, searchTerm, selectedRole, selectedStatus, sortBy]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage));
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredUsers.slice(start, start + itemsPerPage);
  }, [filteredUsers, currentPage, itemsPerPage]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
    }
  };

  // Toggle user lock/unlock status
  const handleToggleStatus = async () => {
    if (!userToToggle) return;
    setIsSubmitting(true);
    const newStatus = userToToggle.status === 'LOCKED' ? 'ACTIVE' : 'LOCKED';

    try {
      await userService.updateUserStatus(userToToggle.id, newStatus);
      setUsers(prev =>
        prev.map(u => (u.id === userToToggle.id ? { ...u, status: newStatus } : u))
      );
      setSelectedUser(prev =>
        prev && prev.id === userToToggle.id ? { ...prev, status: newStatus } : prev
      );
      showToast(
        `Đã ${newStatus === 'LOCKED' ? 'khóa' : 'mở khóa'} tài khoản ${userToToggle.fullName || userToToggle.email} thành công!`,
        'success'
      );
      setIsToggleModalOpen(false);
      setUserToToggle(null);
    } catch (error) {
      showToast(
        getApiErrorMessage(error, 'Có lỗi xảy ra khi cập nhật trạng thái người dùng'),
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Toggle verification status
  const handleToggleVerification = async (user) => {
    const currentVerified = Boolean(user.isVerified ?? user.verified);
    const newVerified = !currentVerified;

    try {
      await userService.toggleUserVerification(user.id, newVerified);
      setUsers(prev =>
        prev.map(u => (u.id === user.id ? { ...u, isVerified: newVerified, verified: newVerified } : u))
      );
      setSelectedUser(prev =>
        prev && prev.id === user.id ? { ...prev, isVerified: newVerified, verified: newVerified } : prev
      );
      showToast(
        `Đã ${newVerified ? 'xác thực' : 'hủy xác thực'} người dùng ${user.fullName || user.email}!`,
        'success'
      );
    } catch (error) {
      showToast(
        getApiErrorMessage(error, 'Không thể cập nhật trạng thái xác thực'),
        'error'
      );
    }
  };

  // KYC Review Handlers
  const handleSelectKycRequest = async (req) => {
    setSelectedKycRequest(req);
    setIsKycDetailOpen(true);
    try {
      const fresh = await upgradeRequestService.getUpgradeRequest(req.id);
      if (fresh) {
        setSelectedKycRequest(prev => (prev && prev.id === req.id ? fresh : prev));
      }
    } catch {
      // Keep row data if detail refresh fails
    }
  };

  const handleViewKycDocument = async (req) => {
    if (!req?.id || kycDocumentLoading) return;
    setKycDocumentLoading(true);
    try {
      const { blob } = await upgradeRequestService.fetchUpgradeRequestDocument(req.id);
      const objectUrl = URL.createObjectURL(blob);
      window.open(objectUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (error) {
      showToast(
        getApiErrorMessage(error, 'Không thể tải tài liệu đính kèm.'),
        'error'
      );
    } finally {
      setKycDocumentLoading(false);
    }
  };

  const handleApproveKyc = async (req) => {
    if (!req || req.status !== 'PENDING' || approvingKycId) return;
    setApprovingKycId(req.id);
    try {
      await upgradeRequestService.approveUpgradeRequest(req.id);
      showToast(
        'Đã duyệt hồ sơ nâng cấp thành công. Người dùng cần đăng nhập lại.',
        'success'
      );
      setIsKycDetailOpen(false);
      setSelectedKycRequest(null);
      fetchUsers(true);
    } catch (error) {
      showToast(
        getApiErrorMessage(error, 'Duyệt hồ sơ nâng cấp thất bại.'),
        'error'
      );
    } finally {
      setApprovingKycId(null);
      fetchUpgradeRequests(true);
    }
  };

  const handleOpenRejectKyc = (req) => {
    if (!req || req.status !== 'PENDING') return;
    setRejectTarget(req);
    setIsRejectModalOpen(true);
  };

  const handleConfirmRejectKyc = async (note) => {
    if (!rejectTarget || rejectTarget.status !== 'PENDING' || rejectingKyc) return;
    setRejectingKyc(true);
    try {
      await upgradeRequestService.rejectUpgradeRequest(rejectTarget.id, note);
      showToast('Đã từ chối hồ sơ nâng cấp.', 'success');
      setIsRejectModalOpen(false);
      setRejectTarget(null);
      setIsKycDetailOpen(false);
      setSelectedKycRequest(null);
    } catch (error) {
      showToast(
        getApiErrorMessage(error, 'Từ chối hồ sơ nâng cấp thất bại.'),
        'error'
      );
    } finally {
      setRejectingKyc(false);
      fetchUpgradeRequests(true);
    }
  };

  // Role Revocation Handlers
  const fetchRoleRevocationObligations = useCallback(async (id) => {
    if (!id) return;
    setObligationsLoading(true);
    setObligationsError(null);
    try {
      const result = await upgradeRequestService.getRoleRevocationObligations(id);
      setObligations(result || { clear: false, blockers: [] });
    } catch (error) {
      setObligations(null);
      setObligationsError(
        getApiErrorMessage(error, 'Không thể kiểm tra nghĩa vụ ràng buộc.')
      );
    } finally {
      setObligationsLoading(false);
    }
  }, []);

  const handleSelectRoleRevocation = async (req) => {
    setSelectedRevocation(req);
    setIsRevocationDetailOpen(true);
    setObligations(null);
    setObligationsError(null);
    fetchRoleRevocationObligations(req.id);
    try {
      const fresh = await upgradeRequestService.getRoleRevocation(req.id);
      if (fresh) {
        setSelectedRevocation(prev => (prev && prev.id === req.id ? fresh : prev));
      }
    } catch {
      // Keep row data if detail refresh fails
    }
  };

  const handleApproveRoleRevocation = async (req) => {
    if (!req || req.status !== 'PENDING' || approvingRevocationId) return;
    setApprovingRevocationId(req.id);
    try {
      await upgradeRequestService.approveRoleRevocation(req.id);
      showToast(
        'Đã duyệt yêu cầu từ bỏ vai trò thành công. Tài khoản đã trở về vai trò Khách tham dự.',
        'success'
      );
      setIsRevocationDetailOpen(false);
      setSelectedRevocation(null);
      setObligations(null);
      fetchUsers(true);
    } catch (error) {
      const conflictBlockers = extractConflictBlockers(error);
      if (conflictBlockers) {
        setObligations({ clear: false, blockers: conflictBlockers });
        setObligationsError(null);
        showToast(
          'Không thể duyệt: tài khoản vẫn còn nghĩa vụ ràng buộc hoặc dịch vụ chưa kiểm tra được.',
          'error'
        );
      } else {
        showToast(
          getApiErrorMessage(error, 'Duyệt yêu cầu từ bỏ vai trò thất bại.'),
          'error'
        );
      }
    } finally {
      setApprovingRevocationId(null);
      fetchRoleRevocations(true);
    }
  };

  const handleOpenRejectRoleRevocation = (req) => {
    if (!req || req.status !== 'PENDING') return;
    setRevocationRejectTarget(req);
    setIsRevocationRejectOpen(true);
  };

  const handleConfirmRejectRoleRevocation = async (note) => {
    if (!revocationRejectTarget || revocationRejectTarget.status !== 'PENDING' || rejectingRevocation) return;
    setRejectingRevocation(true);
    try {
      await upgradeRequestService.rejectRoleRevocation(revocationRejectTarget.id, note);
      showToast('Đã từ chối yêu cầu từ bỏ vai trò.', 'success');
      setIsRevocationRejectOpen(false);
      setRevocationRejectTarget(null);
      setIsRevocationDetailOpen(false);
      setSelectedRevocation(null);
      setObligations(null);
    } catch (error) {
      showToast(
        getApiErrorMessage(error, 'Từ chối yêu cầu từ bỏ vai trò thất bại.'),
        'error'
      );
    } finally {
      setRejectingRevocation(false);
      fetchRoleRevocations(true);
    }
  };

  // Export users to CSV
  const handleExportCSV = () => {
    showToast('Đang tạo file xuất dữ liệu người dùng...', 'info');
    setTimeout(() => {
      const headers = ['ID', 'Họ tên', 'Email', 'Vai trò', 'Xác thực', 'Trạng thái', 'Số điện thoại', 'Địa chỉ', 'Website', 'Ngày cập nhật'];
      const rows = filteredUsers.map(u => [
        `"${u.id || ''}"`,
        `"${u.fullName || ''}"`,
        `"${u.email || ''}"`,
        `"${u.role || ''}"`,
        `"${Boolean(u.isVerified ?? u.verified) ? 'Đã xác thực' : 'Chưa xác thực'}"`,
        `"${u.status === 'LOCKED' ? 'Đã khóa' : 'Hoạt động'}"`,
        `"${u.phone || ''}"`,
        `"${u.address || ''}"`,
        `"${u.website || ''}"`,
        `"${u.createdAt ? new Date(u.createdAt).toLocaleString('vi-VN') : u.updatedAt ? new Date(u.updatedAt).toLocaleString('vi-VN') : (u.joinedDate || '')}"`
      ]);

      const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Danh_sach_nguoi_dung_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Đã xuất file CSV thành công!', 'success');
    }, 500);
  };

  // Helper for role badge
  const renderRoleBadge = (role) => {
    switch (role?.toUpperCase()) {
      case 'ADMIN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
            <Shield className="w-3.5 h-3.5 text-purple-600" />
            Admin
          </span>
        );
      case 'ORGANIZER':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Building2 className="w-3.5 h-3.5 text-amber-600" />
            Nhà tổ chức
          </span>
        );
      case 'VENDOR':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Building2 className="w-3.5 h-3.5 text-emerald-600" />
            Đối tác dịch vụ
          </span>
        );
      case 'ATTENDEE':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <Users className="w-3.5 h-3.5 text-blue-600" />
            Khách tham dự
          </span>
        );
    }
  };

  // Helper for user avatar initials
  const getInitials = (name, email) => {
    if (name) {
      const parts = name.trim().split(' ');
      if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
      return name.slice(0, 2).toUpperCase();
    }
    if (email) return email.slice(0, 2).toUpperCase();
    return 'US';
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast.visible && (
          <Motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-6 right-6 z-[9999] px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-sm font-semibold ${
              toast.type === 'error'
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : toast.type === 'info'
                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            {toast.type === 'error' ? (
              <XCircle className="w-5 h-5 text-rose-600" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            )}
            <span>{toast.message}</span>
          </Motion.div>
        )}
      </AnimatePresence>

      {/* Top Page Header */}
      <div className="relative overflow-hidden rounded-[28px] border border-slate-200/80 bg-white p-6 sm:p-7 shadow-sm">
        {/* Decorative background glow */}
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-56 h-56 bg-gradient-to-br from-indigo-100/40 via-purple-100/20 to-transparent rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-600 shadow-md shadow-indigo-500/25 flex items-center justify-center text-white shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Quản lý người dùng
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Tra cứu, phân quyền vai trò và quản lý tài khoản người dùng toàn nền tảng
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start md:self-center">
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white text-xs font-bold shadow-md shadow-indigo-600/25 transition active:scale-95 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Tổng người dùng"
          value={stats.total.toLocaleString()}
          trend="up"
          trendValue="Đang hoạt động"
          icon={Users}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />
        <StatCard
          title="Đối tác dịch vụ (Vendor)"
          value={stats.vendors.toLocaleString()}
          badge={
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-purple-100/80 text-purple-700 border border-purple-200/60">
              <Briefcase className="w-3 h-3 text-purple-600" /> Dịch vụ
            </span>
          }
          icon={Briefcase}
          iconBg="bg-purple-50"
          iconColor="text-purple-600"
        />
        <StatCard
          title="Nhà tổ chức (Organizer)"
          value={stats.organizers.toLocaleString()}
          badge={
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100/80 text-amber-800 border border-amber-200/60">
              <Building2 className="w-3 h-3 text-amber-600" /> Đối tác
            </span>
          }
          icon={Building2}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
        />
        <StatCard
          title="Đã xác thực"
          value={`${stats.verified} / ${stats.total}`}
          trend={stats.total > 0 ? 'up' : 'neutral'}
          trendValue={
            stats.total > 0
              ? `${Math.round((stats.verified / stats.total) * 100)}%`
              : '0%'
          }
          icon={UserCheck}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
        />
      </div>

      {/* Main View Tabs: Users vs Pending KYC */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-white border border-slate-200/80 rounded-2xl w-fit shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'users'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Danh sách người dùng</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
              activeTab === 'users'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {stats.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('kyc')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'kyc'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>Hồ sơ nâng cấp chờ duyệt</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
              activeTab === 'kyc'
                ? 'bg-white/20 text-white'
                : pendingKycCount > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {pendingKycCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('revocations')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'revocations'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <UserMinus className="w-4 h-4" />
          <span>Yêu cầu từ bỏ vai trò</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
              activeTab === 'revocations'
                ? 'bg-white/20 text-white'
                : pendingRevocationCount > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {pendingRevocationCount}
          </span>
        </button>
      </div>

      {activeTab === 'kyc' ? (
        <KycReviewSection
          requests={kycRequests}
          loading={kycLoading}
          refreshing={kycRefreshing}
          error={kycError}
          statusFilter={kycStatusFilter}
          onStatusFilterChange={(nextStatus) => {
            setKycStatusFilter(nextStatus);
            setKycPage(0);
          }}
          page={kycPage}
          totalPages={kycTotalPages}
          totalElements={kycTotalElements}
          onPageChange={(nextPage) => setKycPage(Math.max(0, nextPage))}
          onRetry={() => fetchUpgradeRequests(false)}
          onSelectRequest={handleSelectKycRequest}
          onApprove={handleApproveKyc}
          onOpenReject={handleOpenRejectKyc}
          approvingId={approvingKycId}
        />
      ) : activeTab === 'revocations' ? (
        <RoleRevocationSection
          requests={roleRevocations}
          loading={revocationLoading}
          refreshing={revocationRefreshing}
          error={revocationError}
          statusFilter={revocationStatusFilter}
          onStatusFilterChange={(nextStatus) => {
            setRevocationStatusFilter(nextStatus);
            setRevocationPage(0);
          }}
          page={revocationPage}
          totalPages={revocationTotalPages}
          totalElements={revocationTotalElements}
          onPageChange={(nextPage) => setRevocationPage(Math.max(0, nextPage))}
          onRetry={() => fetchRoleRevocations(false)}
          onSelectRequest={handleSelectRoleRevocation}
          onApprove={handleApproveRoleRevocation}
          onOpenReject={handleOpenRejectRoleRevocation}
          approvingId={approvingRevocationId}
        />
      ) : (
      <>
      {/* Filters and Controls */}
      <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
          {/* Search Bar */}
          <div className="relative w-full lg:w-96">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm theo tên, email, số điện thoại, công ty..."
              className="w-full pl-11 pr-4 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Role Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-50 border border-slate-200 rounded-2xl w-full lg:w-auto">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'ORGANIZER', label: 'Nhà tổ chức' },
              { id: 'VENDOR', label: 'Đối tác' },
              { id: 'ATTENDEE', label: 'Khách tham gia' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setSelectedRole(tab.id);
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  selectedRole === tab.id
                    ? 'bg-white text-indigo-700 shadow-sm border border-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Additional Filter Selects */}
          <div className="flex items-center gap-2.5 w-full lg:w-auto justify-end">
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="VERIFIED">Đã xác thực</option>
              <option value="UNVERIFIED">Chưa xác thực</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="LOCKED">Đã khóa</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="newest">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
              <option value="name">Tên A-Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="w-full">
          <table className="w-full text-left border-collapse table-fixed">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="w-[32%] py-3.5 px-4">Người dùng</th>
                <th className="w-[15%] py-3.5 px-3">Vai trò</th>
                <th className="w-[19%] py-3.5 px-3">Liên hệ</th>
                <th className="w-[12%] py-3.5 px-3 text-center">Xác minh</th>
                <th className="w-[12%] py-3.5 px-3 text-center">Trạng thái</th>
                <th className="w-[10%] py-3.5 px-4 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                // Skeletons
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-slate-200" />
                        <div className="space-y-1.5">
                          <div className="w-32 h-3.5 bg-slate-200 rounded" />
                          <div className="w-24 h-3 bg-slate-100 rounded" />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3"><div className="w-20 h-6 bg-slate-200 rounded-md" /></td>
                    <td className="py-3 px-3"><div className="w-28 h-4 bg-slate-100 rounded" /></td>
                    <td className="py-3 px-3 text-center"><div className="w-16 h-5 bg-slate-200 rounded-md mx-auto" /></td>
                    <td className="py-3 px-3 text-center"><div className="w-16 h-5 bg-slate-200 rounded-md mx-auto" /></td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 w-16 mx-auto">
                        <div className="w-7 h-7 bg-slate-200 rounded-lg shrink-0" />
                        <div className="w-7 h-7 bg-slate-200 rounded-lg shrink-0" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : usersError ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-slate-500">
                    <AlertTriangle className="w-12 h-12 mx-auto text-rose-400 mb-3" />
                    <p className="font-bold text-slate-800">Không thể tải danh sách người dùng</p>
                    <p className="text-xs text-rose-600 mt-1">{usersError}</p>
                    <button
                      type="button"
                      onClick={() => fetchUsers(false)}
                      className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Thử lại</span>
                    </button>
                  </td>
                </tr>
              ) : paginatedUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-slate-400">
                    <Users className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                    <p className="font-bold text-slate-600">Không tìm thấy người dùng nào</p>
                    <p className="text-xs text-slate-400 mt-1">Thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc.</p>
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((user) => {
                  const isVerified = Boolean(user.isVerified ?? user.verified);
                  const isLocked = user.status === 'LOCKED';

                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* User Info */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          {user.avatar ? (
                            <img
                              src={user.avatar}
                              alt={user.fullName || user.email}
                              className="w-10 h-10 rounded-2xl object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-indigo-700 text-white font-bold flex items-center justify-center text-xs shadow-sm shrink-0">
                              {getInitials(user.fullName, user.email)}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-slate-900 group-hover:text-indigo-600 transition flex items-center gap-1.5 truncate">
                              <span className="truncate">{user.fullName || 'Chưa đặt tên'}</span>
                              {user.role === 'ADMIN' && (
                                <Shield className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                              )}
                            </div>
                            <div className="text-slate-400 font-medium text-[11px] flex items-center gap-1 mt-0.5 truncate">
                              <Mail className="w-3 h-3 shrink-0" />
                              <span className="truncate">{user.email}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Role */}
                      <td className="py-3 px-3">
                        {renderRoleBadge(user.role)}
                      </td>

                      {/* Contact */}
                      <td className="py-3 px-3">
                        <div className="space-y-1 text-[11px] text-slate-600 min-w-0">
                          {user.phone ? (
                            <div className="flex items-center gap-1.5 font-medium truncate">
                              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{user.phone}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">Chưa có SĐT</span>
                          )}
                          {user.address && (
                            <div className="flex items-center gap-1.5 text-slate-400 truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{user.address}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Verification Status */}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleVerification(user)}
                          title="Bấm để bật/tắt trạng thái xác thực"
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold transition hover:scale-105 ${
                            isVerified
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {isVerified ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Đã xác thực
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3 text-slate-400" />
                              Chưa xác thực
                            </>
                          )}
                        </button>
                      </td>

                      {/* Account Status */}
                      <td className="py-3 px-3 text-center">
                        {isLocked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            Đã khóa
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Hoạt động
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5 w-16 mx-auto">
                          <button
                            onClick={() => {
                              setSelectedUser(user);
                              setIsDetailModalOpen(true);
                            }}
                            className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-indigo-50 hover:text-indigo-600 text-slate-500 transition flex items-center justify-center cursor-pointer shrink-0"
                            title="Xem chi tiết người dùng"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {user.role !== 'ADMIN' ? (
                            <button
                              onClick={() => {
                                setUserToToggle(user);
                                setIsToggleModalOpen(true);
                              }}
                              className={`w-7 h-7 rounded-lg transition flex items-center justify-center cursor-pointer shrink-0 ${
                                isLocked
                                  ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                                  : 'bg-rose-50 text-rose-600 hover:bg-rose-100'
                              }`}
                              title={isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
                            >
                              {isLocked ? (
                                <UserCheck className="w-3.5 h-3.5" />
                              ) : (
                                <UserX className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <div className="w-7 h-7 shrink-0" aria-hidden="true" />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {!loading && filteredUsers.length > 0 && (
          <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div>
              Hiển thị{' '}
              <strong className="text-slate-800">
                {(currentPage - 1) * itemsPerPage + 1} -{' '}
                {Math.min(currentPage * itemsPerPage, filteredUsers.length)}
              </strong>{' '}
              trong tổng số{' '}
              <strong className="text-slate-800">{filteredUsers.length}</strong> người dùng
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {Array.from({ length: totalPages }).map((_, i) => {
                const pageNumber = i + 1;
                if (
                  pageNumber === 1 ||
                  pageNumber === totalPages ||
                  (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                ) {
                  return (
                    <button
                      key={pageNumber}
                      onClick={() => handlePageChange(pageNumber)}
                      className={`w-8 h-8 rounded-xl font-bold transition text-xs ${
                        currentPage === pageNumber
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'hover:bg-slate-100 text-slate-600'
                      }`}
                    >
                      {pageNumber}
                    </button>
                  );
                }
                if (pageNumber === currentPage - 2 || pageNumber === currentPage + 2) {
                  return <span key={pageNumber} className="px-1 text-slate-400">...</span>;
                }
                return null;
              })}

              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {/* User Detail Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isDetailModalOpen && selectedUser && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
            >
              {/* Header */}
              <div className="p-6 bg-gradient-to-r from-indigo-50/70 via-slate-50 to-purple-50/50 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-bold flex items-center justify-center text-sm shadow-md shadow-indigo-500/20">
                    {getInitials(selectedUser.fullName, selectedUser.email)}
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                      {selectedUser.fullName || 'Người dùng'}
                      {renderRoleBadge(selectedUser.role)}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">{selectedUser.email}</p>
                  </div>
                </div>

                <button
                  onClick={() => setIsDetailModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 border border-slate-200 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Mã định danh (User ID)</span>
                    <span className="font-mono text-slate-700 font-bold break-all text-[11px]">{selectedUser.id}</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Trạng thái xác minh</span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {Boolean(selectedUser.isVerified ?? selectedUser.verified) ? (
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Đã xác thực KYC/Email
                        </span>
                      ) : (
                        <span className="text-slate-500 font-bold flex items-center gap-1">
                          <XCircle className="w-4 h-4 text-slate-400" /> Chưa xác thực
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/70 border border-slate-100">
                    <div className="flex items-center gap-2 text-slate-500">
                      <Phone className="w-4 h-4 text-slate-400" />
                      <span>Số điện thoại:</span>
                    </div>
                    <span className="font-bold text-slate-900">{selectedUser.phone || 'Chưa cập nhật'}</span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/70 border border-slate-100">
                    <div className="flex items-center gap-2 text-slate-500">
                      <MapPin className="w-4 h-4 text-slate-400" />
                      <span>Địa chỉ liên hệ:</span>
                    </div>
                    <span className="font-bold text-slate-900 text-right max-w-xs">{selectedUser.address || 'Chưa cập nhật'}</span>
                  </div>

                  {selectedUser.website && (
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/70 border border-slate-100">
                      <div className="flex items-center gap-2 text-slate-500">
                        <Globe className="w-4 h-4 text-slate-400" />
                        <span>Trang web / Doanh nghiệp:</span>
                      </div>
                      <a
                        href={selectedUser.website}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold text-indigo-600 hover:underline"
                      >
                        {selectedUser.website}
                      </a>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-4 p-3 rounded-2xl bg-slate-50/70 border border-slate-100">
                    <div className="flex items-center gap-2 text-slate-500 shrink-0">
                      <Calendar className="w-4 h-4 text-slate-400" />
                      <span>Ngày tham gia / Cập nhật:</span>
                    </div>
                    <span className="font-bold text-slate-700 text-right">
                      {(() => {
                        const formatDateTime = (value) =>
                          new Date(value).toLocaleString('vi-VN', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                        const created = selectedUser.createdAt ? new Date(selectedUser.createdAt) : null;
                        const updated = selectedUser.updatedAt ? new Date(selectedUser.updatedAt) : null;
                        const hasValidCreated = created && !Number.isNaN(created.getTime());
                        const hasValidUpdated = updated && !Number.isNaN(updated.getTime());

                        if (hasValidCreated && hasValidUpdated) {
                          const diffMs = Math.abs(updated.getTime() - created.getTime());
                          if (diffMs > 60 * 1000) {
                            return `${formatDateTime(created)} (Cập nhật: ${formatDateTime(updated)})`;
                          }
                          return formatDateTime(created);
                        }
                        if (hasValidCreated) return formatDateTime(created);
                        if (hasValidUpdated) return formatDateTime(updated);
                        return selectedUser.joinedDate || 'Chưa cập nhật';
                      })()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition"
                >
                  Đóng
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body
    )}

      {/* Toggle Lock / Status Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isToggleModalOpen && userToToggle && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                  userToToggle.status === 'LOCKED'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-rose-50 text-rose-600'
                }`}>
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {userToToggle.status === 'LOCKED' ? 'Mở khóa tài khoản?' : 'Khóa tài khoản người dùng?'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {userToToggle.fullName || userToToggle.email}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {userToToggle.status === 'LOCKED'
                  ? 'Tài khoản sau khi mở khóa sẽ có thể đăng nhập và tiếp tục các thao tác trên nền tảng bình thường.'
                  : 'Tài khoản này sẽ bị vô hiệu hóa quyền đăng nhập và tạm ngưng các giao dịch vé hoặc sự kiện liên quan.'}
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsToggleModalOpen(false);
                    setUserToToggle(null);
                  }}
                  disabled={isSubmitting}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition"
                >
                  Hủy bỏ
                </button>

                <button
                  type="button"
                  onClick={handleToggleStatus}
                  disabled={isSubmitting}
                  className={`px-5 py-2.5 rounded-xl text-xs font-bold text-white transition shadow-sm ${
                    userToToggle.status === 'LOCKED'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {isSubmitting ? 'Đang xử lý...' : userToToggle.status === 'LOCKED' ? 'Xác nhận mở khóa' : 'Xác nhận khóa'}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body
    )}

      {/* KYC Detail Modal */}
      <KycDetailModal
        isOpen={isKycDetailOpen}
        request={selectedKycRequest}
        onClose={() => {
          setIsKycDetailOpen(false);
          setSelectedKycRequest(null);
        }}
        onViewDocument={handleViewKycDocument}
        documentLoading={kycDocumentLoading}
        onApprove={handleApproveKyc}
        onOpenReject={handleOpenRejectKyc}
        approving={Boolean(approvingKycId && selectedKycRequest?.id === approvingKycId)}
      />

      {/* KYC Reject Modal */}
      <KycRejectModal
        isOpen={isRejectModalOpen}
        request={rejectTarget}
        submitting={rejectingKyc}
        onClose={() => {
          setIsRejectModalOpen(false);
          setRejectTarget(null);
        }}
        onConfirm={handleConfirmRejectKyc}
      />

      {/* Role Revocation Detail Modal */}
      <RoleRevocationDetailModal
        isOpen={isRevocationDetailOpen}
        request={selectedRevocation}
        obligations={obligations}
        obligationsLoading={obligationsLoading}
        obligationsError={obligationsError}
        onRefreshObligations={fetchRoleRevocationObligations}
        onClose={() => {
          setIsRevocationDetailOpen(false);
          setSelectedRevocation(null);
          setObligations(null);
          setObligationsError(null);
        }}
        onApprove={handleApproveRoleRevocation}
        onOpenReject={handleOpenRejectRoleRevocation}
        approving={Boolean(approvingRevocationId && selectedRevocation?.id === approvingRevocationId)}
      />

      {/* Role Revocation Reject Modal */}
      <KycRejectModal
        isOpen={isRevocationRejectOpen}
        request={revocationRejectTarget}
        submitting={rejectingRevocation}
        title="Từ chối yêu cầu từ bỏ vai trò?"
        subtitle={revocationRejectTarget?.userEmail}
        placeholder="Nhập lý do từ chối yêu cầu từ bỏ vai trò..."
        onClose={() => {
          setIsRevocationRejectOpen(false);
          setRevocationRejectTarget(null);
        }}
        onConfirm={handleConfirmRejectRoleRevocation}
      />
    </div>
  );
};

export default UserManagementPage;
