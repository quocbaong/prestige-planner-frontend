import React from 'react';
import { Link } from 'react-router-dom';
import { validateCards, toRoute, formatCardAsOf, cardLabels } from './aiResourceCards.js';

/**
 * Renders server-built Event/Order/Ticket resource cards with allowlisted deep links.
 * Renders nothing when contentStatus is REDACTED or no valid cards remain.
 * Never renders QR codes, ticket codes, payment links, citation chips, or outcome labels.
 */
export function AiResourceCards({
  cards = [],
  contentStatus = 'AVAILABLE',
  className = '',
}) {
  if (contentStatus === 'REDACTED') {
    return null;
  }

  const validCards = validateCards(cards);
  if (validCards.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-1.5 ${className}`} role="list" aria-label="Tài nguyên liên quan">
      {validCards.map((card, index) => {
        const route = toRoute(card);
        if (!route) return null;

        const { kind, status } = cardLabels(card);
        const asOfFormatted = formatCardAsOf(card.asOf);
        const key = `${card.type}-${card.resourceId}-${card.routeKey}-${index}`;

        return (
          <div key={key} role="listitem">
            {/* Same look as the mobile card: 12px corners, title / kind + status / update time. */}
            <Link
              to={route}
              aria-label={`${kind}: ${card.title} (${status})`}
              className="flex flex-col gap-1.5 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/80 px-3 py-2.5 text-left transition hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/40 dark:hover:bg-slate-800/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span className="text-[13px] font-bold text-slate-900 dark:text-slate-100 line-clamp-2 break-words">
                {card.title}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{kind}</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                  {status}
                </span>
              </span>
              {asOfFormatted && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cập nhật lúc {asOfFormatted}
                </span>
              )}
            </Link>
          </div>
        );
      })}
    </div>
  );
}

export default AiResourceCards;
