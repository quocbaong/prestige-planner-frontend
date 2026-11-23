import React from 'react';
import { ArrowUpRight, ArrowDownRight, Star, AlertCircle } from 'lucide-react';

/**
 * Checks if trendValue is an actual % or numeric metric ("có % đồ thì để k thì bỏ")
 */
const isMetricTrend = (val) => {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  // Keep if contains % (e.g. +100%, +18.2%, 0%, 95%)
  if (trimmed.includes('%')) return true;
  // Keep if has +/- followed by number (e.g. +3, +1, -2)
  if (/^[+-]\s*\d+/.test(trimmed)) return true;
  // Keep if starts with a number followed by a count or metric keyword (e.g. '4 tổng', '2 sự kiện')
  if (/^\d+\s*(tổng|sự kiện|khách|đơn|mục)/i.test(trimmed)) return true;
  return false;
};

const StatCard = ({
  title,
  value,
  subtext,
  trend,
  trendValue,
  icon: Icon,
  iconBg,
  iconColor,
  rating,
  badge,
  valueColor
}) => {
  const showBadge = Boolean(badge);
  const showTrend = isMetricTrend(trendValue);
  const showRating = rating !== undefined && rating !== null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between">
      {/* Top row: Icon + Title */}
      <div className="flex items-center gap-3">
        {Icon && (
          <div className={`rounded-xl p-2.5 shrink-0 ${iconBg || 'bg-indigo-50 dark:bg-indigo-950/60'} ${iconColor || 'text-indigo-600 dark:text-indigo-400'}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate" title={title}>
          {title}
        </p>
      </div>

      {/* Bottom row: Value + Trend / Badge (if any) */}
      <div className="mt-4 flex items-baseline justify-between gap-3">
        <div className="shrink-0">
          <h3 className={`text-xl sm:text-2xl font-extrabold ${valueColor || 'text-slate-900 dark:text-white'} tracking-tight whitespace-nowrap`}>
            {value}
          </h3>
          {subtext && <p className="mt-0.5 text-xs font-medium text-slate-400">{subtext}</p>}
        </div>

        {showBadge ? (
          badge
        ) : showTrend ? (
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold shrink-0 border ${
            trend === 'down' ? 'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50' :
            trend === 'warning' ? 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50' :
            trend === 'neutral' ? 'bg-slate-50 text-slate-700 border-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' :
            'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50'
          }`}>
            {trend === 'down' ? <ArrowDownRight className="h-3 w-3" /> :
             trend === 'warning' ? <AlertCircle className="h-3 w-3" /> :
             trend === 'neutral' ? null :
             <ArrowUpRight className="h-3 w-3" />}
            {trendValue}
          </span>
        ) : showRating ? (
          <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-1 text-xs font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50 shrink-0">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>{rating > 0 ? rating : '5.0'}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default StatCard;
