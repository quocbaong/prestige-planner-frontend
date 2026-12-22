import { useEffect, useRef, useState } from 'react';
import { Plus, X, Loader2 } from 'lucide-react';
import { backgroundError } from './bannerHistory.js';

export default function BannerBackground({ api, value, onChange, busy, setBusy, disabled, children }) {
  const input = useRef(null);
  const dialog = useRef(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const locked = disabled || busy;

  useEffect(() => {
    if (!value?.id) return;
    let cancelled = false;
    let objectUrl;
    api.getBackground(value.id).then(blob => {
      if (!cancelled) {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      }
    }).catch(() => {
      if (!cancelled) setError('Không tải được ảnh nền. Hãy chọn lại ảnh hoặc xóa ảnh trước khi tạo.');
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, value?.id]);

  async function attach(files) {
    if (locked || !files?.length) return;
    const file = files[0];
    const problem = files.length > 1 ? 'Mỗi lần chỉ chọn một ảnh nền.' : backgroundError(file);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    try {
      const next = await api.uploadBackground(file);
      setUrl('');
      onChange(next);
    } catch {
      setError('Không thể tải ảnh lên. Hãy kiểm tra kết nối, định dạng và kích thước ảnh (tối đa 24 megapixel).');
    } finally { setBusy(false); }
  }

  return <>
    <div className="rounded-[12px] border border-slate-200 bg-slate-50/50 focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-500/10"
      onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); attach(e.dataTransfer.files); }}
      onPaste={e => { if (e.clipboardData.files.length) { e.preventDefault(); attach(e.clipboardData.files); } }}>
      {value && <div className="relative m-3 mb-0 inline-block">
        <button type="button" onClick={() => dialog.current.showModal()} disabled={!url} aria-label="Xem ảnh nền">
          {url ? <img src={url} alt="Ảnh nền banner" className="h-20 w-32 rounded-[8px] object-cover"/> :
            <span className="text-xs text-slate-500">Ảnh nền đã đính kèm</span>}
        </button>
        <button type="button" aria-label="Xóa ảnh nền" disabled={locked}
          onClick={() => { onChange(null); setError(''); setUrl(''); }}
          className="absolute -right-2 -top-2 rounded-full bg-slate-900 p-1 text-white"><X size={14}/></button>
      </div>}
      {children}
      <div className="flex items-center gap-2 px-3 pb-3">
        <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp"
          onChange={e => { attach(e.target.files); e.target.value = ''; }} />
        <button type="button" aria-label={value ? 'Thay ảnh nền' : 'Thêm ảnh nền'} disabled={locked}
          title="Chọn ảnh JPG, PNG hoặc WebP, tối đa 10 MB" onClick={() => input.current.click()}
          className="rounded-full border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-indigo-50 disabled:opacity-50">
          {busy ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>}
        </button>
        <span className="text-[11px] text-slate-500">{value ? 'Cả 4 banner sẽ sử dụng ảnh nền của bạn với 4 bố cục khác nhau.' :
          'Thêm ảnh nền, kéo thả hoặc dán ảnh · JPG, PNG, WebP · Tối đa 10 MB'}</span>
      </div>
    </div>
    {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
    <dialog ref={dialog} className="m-auto max-w-[90vw] rounded-xl backdrop:bg-black/60" onClick={() => dialog.current.close()}>
      {url && <img className="max-h-[85vh]" src={url} alt="Xem toàn bộ ảnh nền"/>}
      <button type="button" className="absolute right-2 top-2 rounded-full bg-white p-2" aria-label="Đóng"><X size={16}/></button>
    </dialog>
  </>;
}
