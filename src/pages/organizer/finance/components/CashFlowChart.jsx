import { useId, useMemo, useState } from 'react';
import { motion as Motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, EyeOff, ChartNoAxesCombined } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cashFlowChart } from '../cashFlowChart';

const series = [
  { key: 'revenue', label: 'Doanh thu', color: '#6255ed' },
  { key: 'expenses', label: 'Chi phí', color: '#f15672' },
  { key: 'withdrawals', label: 'Đã rút', color: '#0aaa91' },
];
const ranges = [['yearly', '12 tháng'], ['monthly', '30 ngày']];
const axisAmount = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const money = value => Number(value).toLocaleString('vi-VN') + ' đ';

function CashTooltip({ active, payload, label, year }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-44 rounded-2xl border border-slate-700/50 bg-slate-950/95 px-4 py-3 text-xs text-white shadow-xl backdrop-blur">
      <p className="mb-2 border-b border-white/15 pb-2 font-semibold text-slate-300">
        {year ? `Tháng ${String(label).slice(1)}/${year}` : `Ngày ${label}`}
      </p>
      {payload.map(item => (
        <div key={item.dataKey} className="mt-2 flex items-center justify-between gap-5">
          <span className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
            {item.name}
          </span>
          <strong className="tabular-nums">{money(item.value)}</strong>
        </div>
      ))}
    </div>
  );
}

export default function CashFlowChart({ monthlyRevenue, dailyRevenue, spending, withdrawals, withdrawalsError, pending: recordsPending, onRetry }) {
  const id = useId().replace(/:/g, '');
  const reduceMotion = useReducedMotion();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [range, setRange] = useState('yearly');
  const [hidden, setHidden] = useState([]);
  const [animateRange, setAnimateRange] = useState(false);
  const yearly = range === 'yearly';
  const revenue = yearly ? monthlyRevenue : dailyRevenue;
  const data = useMemo(() => cashFlowChart({
    year, range, revenue: Array.isArray(revenue) ? revenue : [], expenses: spending?.rows ?? [], withdrawals,
  }), [year, range, revenue, spending, withdrawals]);

  const pending = {
    revenue: yearly ? recordsPending.monthlyRevenue : recordsPending.dailyRevenue,
    expenses: recordsPending.expenses,
    withdrawals: recordsPending.withdrawals,
  };
  const errors = { revenue: !Array.isArray(revenue), expenses: !spending, withdrawals: withdrawalsError };
  const loading = Object.values(pending).some(Boolean);
  const available = series.filter(s => !pending[s.key] && !errors[s.key]);
  const missing = series.filter(s => !pending[s.key] && errors[s.key]);
  const visible = available.filter(s => !hidden.includes(s.key));
  const shown = visible.length ? visible : available;
  const hasValues = data.some(row => shown.some(({ key }) => row[key] > 0));

  function toggle(key) {
    const selected = shown.map(s => s.key);
    const next = selected.includes(key) ? selected.filter(k => k !== key) : [...selected, key];
    setHidden(next.length ? available.filter(s => !next.includes(s.key)).map(s => s.key) : []);
  }

  return (
    <section aria-label="Biểu đồ dòng tiền" className="lg:col-span-2 min-w-0 flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">Dòng tiền</h2>
        <div className="flex flex-wrap items-center gap-2">
          {yearly && (
            <div className="relative">
              <select aria-label="Năm hiển thị" value={year} onChange={e => { setAnimateRange(true); setYear(Number(e.target.value)); }}
                className="cursor-pointer appearance-none rounded-xl border border-slate-200 bg-transparent py-2 pl-3 pr-8 text-xs font-bold text-slate-700 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                {Array.from({ length: Math.max(1, currentYear - 2023) }, (_, i) => (
                  <option key={i} value={currentYear - i}>{currentYear - i}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
            </div>
          )}
          <div role="group" aria-label="Khoảng thời gian" className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {ranges.map(([key, label]) => (
              <button type="button" key={key} aria-pressed={range === key} onClick={() => { setAnimateRange(true); setRange(key); }}
                className={`relative cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-indigo-500 ${range === key ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                {range === key && <Motion.span layoutId={id + '-range'} transition={{ duration: reduceMotion ? 0 : 0.22 }}
                  className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-slate-700" />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-5 text-xs font-bold">
        {series.map(({ key, label, color }) => {
          const enabled = pending[key] || shown.some(s => s.key === key);
          const last = enabled && shown.length === 1;
          const action = last ? 'Hiện tất cả' : enabled ? 'Ẩn đường' : 'Hiện đường';
          return (
            <button type="button" key={key} aria-pressed={enabled} disabled={pending[key] || errors[key]}
              title={pending[key] ? 'Đang tải' : errors[key] ? 'Không có dữ liệu' : last ? action : action + ' ' + label}
              onClick={() => toggle(key)}
              className="flex cursor-pointer items-center gap-1.5 rounded-sm text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline-indigo-500 disabled:cursor-default dark:text-slate-400 dark:hover:text-white">
              {enabled ? <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                : <EyeOff className="size-2.5" />}
              {label}
            </button>
          );
        })}
      </div>

      {missing.length > 0 && (
        <p role="alert" className="text-xs text-slate-500">
          Không tải được dữ liệu {missing.map(s => s.label).join(', ')}.{' '}
          <button type="button" className="font-bold text-indigo-600 underline" onClick={onRetry}>Thử lại</button>
        </p>
      )}
      <div className="relative min-h-[235px] flex-1 sm:min-h-[270px]">
        {!loading && !hasValues ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <ChartNoAxesCombined className="size-8 text-slate-300" />
            {shown.length ? 'Chưa có giao dịch trong khoảng này.' : 'Chưa tải được biểu đồ.'}
            {hidden.length > 0 && <button onClick={() => setHidden([])} className="text-xs font-bold text-indigo-600">Hiện cả ba đường</button>}
          </div>
        ) : (
          <div className="absolute inset-0" aria-busy={loading}>
            {loading && <span role="status" className="absolute top-0 right-0 z-10 text-xs text-slate-500">Đang tải…</span>}
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart key={range + year} data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
                <defs>
                  {series.map(({ key, color }) => (
                    <linearGradient key={key} id={id + key} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={color} stopOpacity={0.18} />
                      <stop offset="100%" stopColor={color} stopOpacity={0.008} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="4 5" stroke="currentColor" className="text-slate-200 dark:text-slate-700" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={10} minTickGap={12}
                  tick={{ fill: '#8593aa', fontSize: 11, fontWeight: 600 }} />
                <YAxis width={53} tickCount={5} tickLine={false} axisLine={false} tickMargin={8} allowDecimals={false}
                  tick={loading && !hasValues ? false : { fill: '#8593aa', fontSize: 11, fontWeight: 600 }} tickFormatter={value => axisAmount.format(value)} />
                <Tooltip content={<CashTooltip year={yearly ? year : null} />} cursor={{ stroke: '#94a3b8', strokeDasharray: '4 4' }}
                  animationDuration={120} isAnimationActive={!reduceMotion} />
                {shown.map(({ key, label, color }, index) => (
                  <Area key={key} dataKey={key} name={label} type="monotone" stroke={color} strokeWidth={2.6}
                    strokeLinecap="round" fill={`url(#${id + key})`} fillOpacity={1}
                    isAnimationActive={animateRange && !loading && !reduceMotion} animationBegin={index * 30} animationDuration={350} animationEasing="ease-out"
                    dot={false} activeDot={{ r: 5, strokeWidth: 2.5, stroke: '#fff', fill: color }} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
