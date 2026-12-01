import { useCallback, useSyncExternalStore } from 'react';
import { chatService } from '@/services/core/chatService';
import { createChatUnreadStore } from '@/services/core/chatUnreadStore';

const store = createChatUnreadStore({
  fetchCount: () => chatService.getUnreadCount(),
  events: window,
});

export function useChatUnreadCount(userId) {
  const subscribe = useCallback((listener) => store.subscribe(userId, listener), [userId]);
  const getSnapshot = useCallback(() => store.getSnapshot(userId), [userId]);
  return useSyncExternalStore(subscribe, getSnapshot);
}
