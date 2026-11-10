// Keep the existing unread count as an upper bound while messages are missing.
export function unreadCountAfterRead(conv, nextReadSeq) {
  const lastSeq = Number(conv?.lastMessageSeq || 0);
  if (nextReadSeq >= lastSeq) return 0;
  if (!conv?.messagesLoaded) return Number(conv?.unreadCount || 0);

  const known = new Map();
  for (const message of conv.messages || []) {
    if (Number.isSafeInteger(message?.seq) && message.seq > nextReadSeq && message.seq <= lastSeq) {
      known.set(message.seq, message);
    }
  }
  const partnerCount = [...known.values()].filter((message) => message.sender !== 'me').length;
  const missingCount = Math.max(0, lastSeq - nextReadSeq - known.size);
  if (missingCount === 0) return partnerCount;
  return Math.max(partnerCount, Math.min(Number(conv?.unreadCount || 0), partnerCount + missingCount));
}

const aborted = () => Object.assign(new Error('Chat operation cancelled'), { name: 'AbortError' });

export async function retryChatOperation(operation, { signal, delays = [1000, 2000, 4000] } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    if (signal?.aborted) throw aborted();
    try {
      const result = await operation();
      if (signal?.aborted) throw aborted();
      return result;
    } catch (error) {
      if (signal?.aborted) throw aborted();
      const status = error?.apiError?.status ?? error?.response?.status ?? error?.status ?? 0;
      if (attempt >= delays.length || (status !== 0 && status !== 408 && status !== 429 && status < 500)) throw error;
      await new Promise((resolve, reject) => {
        const onAbort = () => { clearTimeout(timer); reject(aborted()); };
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        }, delays[attempt]);
        signal?.addEventListener('abort', onAbort, { once: true });
        if (signal?.aborted) onAbort();
      });
    }
  }
}
