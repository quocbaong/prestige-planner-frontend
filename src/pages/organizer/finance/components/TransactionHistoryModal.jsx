import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Search,
  Download,
  History,
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  RotateCcw,
  CheckCircle2,
  Clock,
  AlertCircle
} from 'lucide-react';

const statusConfig = {
  SUCCESS: { label: 'Thành công', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PENDING: { label: 'Đang chờ', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  FAILED: { label: 'Thất bại', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  CANCELLED: { label: 'Đã hủy', badge: 'bg-slate-100 text-slate-600 border-slate-200' }
};

const renderTypeBadge = (type) => {
  switch (type) {
    case 'Thu nhập':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70 whitespace-nowrap">
          <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
          Thu nhập
        </span>
      );
    case 'Rút tiền':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200/70 whitespace-nowrap">
          <ArrowUpRight className="w-3.5 h-3.5 text-blue-600" />
          Rút tiền
        </span>
      );
    case 'Phí sàn':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200/70 whitespace-nowrap">
          <Receipt className="w-3.5 h-3.5 text-purple-600" />
          Phí sàn
        </span>
      );
    case 'Hoàn tiền':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200/70 whitespace-nowrap">
          <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
          Hoàn tiền
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
          {type || '--'}
        </span>
      );
  }
};

const formatCurrency = (value) => {
  if (value === undefined || value === null) return '0 đ';
  const num = Number(value) || 0;
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  return `${sign}${Math.abs(num).toLocaleString('vi-VN')} đ`;
};

const TransactionHistoryModal = ({ isOpen, onClose, transactions = [], loadError, onRetry }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeType, setActiveType] = useState('all');

  if (!isOpen) return null;

  const handleExportCSV = () => {
    const headers = ['Mã giao dịch', 'Nội dung', 'Loại', 'Thời gian', 'Số tiền', 'Trạng thái'];

    const csvRows = filteredTransactions.map((trx) => [
      `"${trx.id || ''}"`,
      `"${(trx.description || '').replace(/"/g, '""')}"`,
      `"${trx.type || ''}"`,
      `"${trx.date || ''}"`,
      trx.amount || 0,
      `"${statusConfig[trx.paymentStatus]?.label || trx.paymentStatus || ''}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const fileName = `Lich_su_giao_dich_${new Date().toLocaleDateString('vi-VN').replace(/\//g, '-')}.csv`;

    link.setAttribute('href', url);
    link.setAttribute('download', fileName);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredTransactions = (transactions || []).filter((trx) => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      (trx.description && trx.description.toLowerCase().includes(term)) ||
      (trx.id && trx.id.toLowerCase().includes(term));
    const matchesType = activeType === 'all' || trx.type === activeType;
    return matchesSearch && matchesType;
  });

  const filterTabs = [
    { id: 'all', label: 'Tất cả' },
    { id: 'Thu nhập', label: 'Thu nhập' },
    { id: 'Rút tiền', label: 'Rút tiền' },
    { id: 'Phí sàn', label: 'Phí sàn' },
    { id: 'Hoàn tiền', label: 'Hoàn tiền' }
  ];

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col font-sans">
        {/* 1. Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Lịch sử giao dịch</h2>
              <p className="text-slate-500 text-xs mt-0.5">
                Xem và quản lý tất cả các giao dịch tài chính phát sinh trên nền tảng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2. Filters & Actions Area */}
        <div className="px-6 py-3.5 bg-slate-50/70 border-b border-slate-100 flex flex-col gap-3 shrink-0">
          {loadError && (
            <p role="alert" className="text-xs text-rose-600 flex items-center gap-1.5 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Không thể tải lịch sử giao dịch.</span>
              <button type="button" onClick={onRetry} className="underline font-bold cursor-pointer">
                Thử lại
              </button>
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Filter Pills */}
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveType(tab.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    activeType === tab.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs hover:border-slate-300 cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Xuất dữ liệu</span>
            </button>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm kiếm theo mô tả hoặc mã giao dịch (ví dụ: TRX-DEP...)"
              className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition shadow-2xs"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 3. Table Content */}
        <div className="flex-1 overflow-y-auto p-6 pt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                <th className="py-3 px-3 w-[44%]">Giao dịch</th>
                <th className="py-3 px-3 text-center w-[15%] whitespace-nowrap">Loại</th>
                <th className="py-3 px-3 text-center w-[16%] whitespace-nowrap">Thời gian</th>
                <th className="py-3 px-3 text-right w-[15%] whitespace-nowrap">Số tiền</th>
                <th className="py-3 px-3 text-center w-[10%] whitespace-nowrap">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTransactions.map((trx) => {
                const status = statusConfig[trx.paymentStatus] || {
                  label: trx.paymentStatus || 'Thành công',
                  badge: 'bg-slate-100 text-slate-600 border-slate-200'
                };

                return (
                  <tr key={trx.id} className="group hover:bg-slate-50/70 transition-colors">
                    {/* Giao dịch */}
                    <td className="py-3.5 px-3">
                      <div className="font-bold text-slate-900 text-xs sm:text-sm group-hover:text-indigo-600 transition-colors leading-snug">
                        {trx.description}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-500">{trx.id}</span>
                      </div>
                    </td>

                    {/* Loại */}
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      {renderTypeBadge(trx.type)}
                    </td>

                    {/* Thời gian */}
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-600">{trx.date}</div>
                    </td>

                    {/* Số tiền */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <div
                        className={`font-bold font-mono text-xs sm:text-sm ${
                          trx.amount > 0
                            ? 'text-emerald-600'
                            : trx.amount < 0
                            ? 'text-rose-600'
                            : 'text-slate-700'
                        }`}
                      >
                        {formatCurrency(trx.amount)}
                      </div>
                    </td>

                    {/* Trạng thái */}
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-full border ${status.badge}`}
                      >
                        {trx.paymentStatus === 'SUCCESS' ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        ) : trx.paymentStatus === 'PENDING' ? (
                          <Clock className="w-3 h-3 text-amber-600" />
                        ) : null}
                        {status.label}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {filteredTransactions.length === 0 && !loadError && (
                <tr>
                  <td colSpan="5" className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <Search className="w-8 h-8 text-slate-300" />
                      <p className="text-slate-500 font-semibold text-xs">Không tìm thấy giao dịch phù hợp</p>
                      <p className="text-slate-400 text-[11px]">Thử thay đổi từ khóa hoặc bộ lọc loại giao dịch</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* 4. Footer */}
        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between shrink-0">
          <div className="text-xs font-bold text-slate-500">
            Tổng cộng:{' '}
            <span className="font-extrabold text-slate-900 bg-white px-2 py-0.5 rounded-md border border-slate-200">
              {filteredTransactions.length} giao dịch
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition cursor-pointer active:scale-95 shadow-xs"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default TransactionHistoryModal;
