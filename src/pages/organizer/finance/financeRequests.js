import { dashboardService } from '@/services/admin/dashboardService';
import { financeService } from '@/services/organizer/financeService';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { serviceExpenses } from './serviceExpenses';

// Share only a short-lived batch for the same signed-in user. Never persist account data.
const batches = new WeakMap();

export function financeRequests(user, refresh = false) {
  const previous = batches.get(user);
  if (!refresh && previous) return previous;

  const batch = {
    transactions: financeService.getTransactions().then(res => res.data),
    monthlyRevenue: dashboardService.getRevenue('month').then(res => res.data),
    dailyRevenue: dashboardService.getRevenue('day').then(res => res.data),
    expenses: marketplaceService.getBookings().then(bookings => serviceExpenses(bookings)),
    withdrawals: financeService.getWithdrawals().then(res => res.data),
  };
  const expire = () => {
    if (batches.get(user) === batch) batches.delete(user);
  };
  if (user) {
    batches.set(user, batch);
    setTimeout(expire, 10000);
  }
  // Prefetch can finish before the user actually opens the page.
  for (const request of Object.values(batch)) request.catch(expire);
  return batch;
}
