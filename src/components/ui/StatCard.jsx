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
    <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
      <div className="mb-3.5 flex items-center justify-between">
        <div className={`rounded-2xl p-2.5 ${iconBg || 'bg-indigo-50'} ${iconColor || 'text-indigo-600'}`}>
          {Icon && <Icon className="h-5 w-5" />}
        </div>
        {badge ? (
          badge
        ) : trendValue ? (
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
            trend === 'down' ? 'bg-rose-50 text-rose-600' :
            trend === 'warning' ? 'bg-amber-50 text-amber-700' :
            trend === 'neutral' ? 'bg-slate-100 text-slate-600' :
            'bg-emerald-50 text-emerald-600'
          }`}>
            {trend === 'down' ? <ArrowDownRight className="h-3.5 w-3.5" /> :
             trend === 'warning' ? <AlertCircle className="h-3.5 w-3.5" /> :
             trend === 'neutral' ? null :
             <ArrowUpRight className="h-3.5 w-3.5" />}
            {trendValue}
          </span>
        ) : null}
        {rating !== undefined && rating !== null && (
          <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-600">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>{rating > 0 ? rating : '5.0'}</span>
          </div>
        )}
      </div>

      <p className="text-sm font-medium text-slate-500 truncate" title={title}>{title}</p>
      <h3 className={`mt-1.5 text-2xl sm:text-3xl font-extrabold ${valueColor || 'text-slate-900'} tracking-tight`}>{value}</h3>
      {subtext && <p className="mt-1 text-xs font-medium text-slate-400">{subtext}</p>}
    </div>
  );
};

export default StatCard;
