import React from 'react';
import { ArrowUpRight, ArrowDownRight, Star, AlertCircle } from 'lucide-react';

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
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 sm:p-6 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
      <div className="mb-3.5 flex items-center justify-between">
        <div className={`rounded-xl p-2.5 ${iconBg || 'bg-indigo-50'} ${iconColor || 'text-indigo-600'}`}>
          {Icon && <Icon className="h-5 w-5" />}
        </div>
        {badge ? (
          badge
        ) : trendValue ? (
          <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold border ${
            trend === 'down' ? 'bg-rose-50 text-rose-700 border-rose-200/70' :
            trend === 'warning' ? 'bg-amber-50 text-amber-700 border-amber-200/70' :
            trend === 'neutral' ? 'bg-slate-50 text-slate-700 border-slate-200/70' :
            'bg-emerald-50 text-emerald-700 border-emerald-200/70'
          }`}>
            {trend === 'down' ? <ArrowDownRight className="h-3.5 w-3.5" /> :
             trend === 'warning' ? <AlertCircle className="h-3.5 w-3.5" /> :
             trend === 'neutral' ? null :
             <ArrowUpRight className="h-3.5 w-3.5" />}
            {trendValue}
          </span>
        ) : null}
        {rating !== undefined && rating !== null && (
          <div className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200/70 px-2 py-0.5 text-xs font-bold text-amber-700">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>{rating > 0 ? rating : '5.0'}</span>
          </div>
        )}
      </div>

      <p className="text-xs sm:text-sm font-semibold text-slate-500 truncate" title={title}>{title}</p>
      <h3 className={`mt-1.5 text-2xl sm:text-3xl font-extrabold ${valueColor || 'text-slate-900'} tracking-tight`}>{value}</h3>
      {subtext && <p className="mt-1 text-xs font-medium text-slate-400">{subtext}</p>}
    </div>
  );
};

export default StatCard;
