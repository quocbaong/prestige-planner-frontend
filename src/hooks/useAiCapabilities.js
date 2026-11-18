/**
 * Session-scoped AI capabilities hook.
 *
 * Components can read AI capabilities once per signed-in user, with the result
 * discarded on logout or user change and failing closed on error.
 *
 * References:
 * - Implementation Plan §8.1 (capabilities to hide/disable; backend still enforces)
 * - API Contract §2, §15.4
 * - Business Spec §19.2
 */

import { useState, useEffect } from 'react';
import { useAuth } from '@/stores/AuthContext.jsx';
import { aiService } from '@/services/core/aiService.js';
import {
  aiCapabilitiesCache,
  createDisabledCapabilitiesState,
} from '@/services/ai/aiCapabilitiesCache.js';
import { getAllFeatureStates } from '@/services/ai/aiCapabilities.js';

export function useAiCapabilities() {
  const auth = useAuth();
  const user = auth?.user;
  const authLoading = auth?.loading ?? false;
  const userId =
    user?.id !== null && user?.id !== undefined && user?.id !== ''
      ? String(user.id)
      : (user?.userId !== null && user?.userId !== undefined && user?.userId !== ''
          ? String(user.userId)
          : null);

  const [fetchedState, setFetchedState] = useState(() => {
    if (!userId) return null;
    const cached = aiCapabilitiesCache.getCached(userId);
    return cached ? { userId, ...cached } : null;
  });

  useEffect(() => {
    if (!userId) {
      aiCapabilitiesCache.invalidate();
      return;
    }

    let cancelled = false;

    aiCapabilitiesCache
      .getCapabilities(userId, () => aiService.getCapabilities())
      .then((res) => {
        if (!cancelled) {
          setFetchedState({
            userId,
            data: res.data,
            states: res.states,
            limits: res.limits,
            pollingOptions: res.pollingOptions,
            error: res.error,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const failState = createDisabledCapabilitiesState(err);
          setFetchedState({
            userId,
            data: failState.data,
            states: failState.states,
            limits: failState.limits,
            pollingOptions: failState.pollingOptions,
            error: failState.error,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!userId) {
    return {
      loading: authLoading,
      states: getAllFeatureStates(null),
      limits: {},
      pollingOptions: {},
      error: null,
    };
  }

  const cached = aiCapabilitiesCache.getCached(userId);
  const effective = fetchedState && fetchedState.userId === userId ? fetchedState : cached;

  if (effective) {
    return {
      loading: false,
      states: effective.states,
      limits: effective.limits,
      pollingOptions: effective.pollingOptions,
      error: effective.error,
    };
  }

  return {
    loading: true,
    states: getAllFeatureStates(null),
    limits: {},
    pollingOptions: {},
    error: null,
  };
}

export default useAiCapabilities;
