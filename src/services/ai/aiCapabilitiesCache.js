/**
 * Session-scoped AI capabilities cache (pure).
 *
 * Keyed by userId:
 * - Stores one in-flight promise and one cached result per signed-in user.
 * - Shares in-flight request among concurrent callers with the same userId.
 * - Invalidates when userId changes or becomes null/empty (logout), never sharing
 *   results across users.
 * - Rejection produces an all-disabled capability state with the mapped error
 *   and does not retry automatically for the same user.
 * - Pure: no DOM or Vite-specific dependencies, safe for Node.js test runner.
 *
 * References:
 * - Implementation Plan §8.1 (capabilities to hide/disable; backend still enforces)
 * - API Contract §2, §15.4
 * - Business Spec §19.2
 */

import {
  getAllFeatureStates,
  getCapabilityLimits,
  getPollingOptions,
} from './aiCapabilities.js';
import { mapAiError } from './aiErrors.js';

/**
 * Creates an all-disabled capability state with empty limits,
 * empty polling options, and an optional mapped error.
 */
export function createDisabledCapabilitiesState(error = null) {
  return {
    data: null,
    states: getAllFeatureStates(null),
    limits: {},
    pollingOptions: {},
    error: error ? mapAiError(error) : null,
  };
}

/**
 * Creates a capability state from a valid CapabilityResponse payload.
 */
export function createCapabilitiesState(data) {
  return {
    data: data || null,
    states: getAllFeatureStates(data),
    limits: getCapabilityLimits(data),
    pollingOptions: getPollingOptions(data),
    error: null,
  };
}

export class AiCapabilitiesCache {
  constructor({ fetcher = null } = {}) {
    this._fetcher = fetcher;
    this._currentUserId = null;
    this._currentPromise = null;
    this._currentResult = null;
  }

  getCurrentUserId() {
    return this._currentUserId;
  }

  getCached(userId) {
    if (userId === null || userId === undefined || userId === '' || String(userId) !== this._currentUserId) {
      return null;
    }
    return this._currentResult;
  }

  getInFlightPromise(userId) {
    if (userId === null || userId === undefined || userId === '' || String(userId) !== this._currentUserId) {
      return null;
    }
    return this._currentPromise;
  }

  invalidate() {
    this._currentUserId = null;
    this._currentPromise = null;
    this._currentResult = null;
  }

  getCapabilities(userId, customFetcher, { force = false } = {}) {
    // 1. Signed-out / null user -> invalidate cache and return all-disabled without calling fetcher
    if (userId === null || userId === undefined || userId === '') {
      this.invalidate();
      return Promise.resolve(createDisabledCapabilitiesState(null));
    }

    const normalizedUserId = String(userId);

    // 2. User change -> invalidate previous user's result and promise
    if (this._currentUserId !== normalizedUserId) {
      this.invalidate();
      this._currentUserId = normalizedUserId;
    }

    // 3. Force refresh if explicitly requested
    if (force) {
      this._currentResult = null;
      this._currentPromise = null;
    }

    // 4. Cached result already exists for this user -> return immediately
    if (this._currentResult) {
      return Promise.resolve(this._currentResult);
    }

    // 5. In-flight promise already exists for this user -> share same request
    if (this._currentPromise) {
      return this._currentPromise;
    }

    const fetcher = customFetcher || this._fetcher;
    if (typeof fetcher !== 'function') {
      const error = new Error('No capabilities fetcher function provided');
      const failState = createDisabledCapabilitiesState(error);
      this._currentResult = failState;
      return Promise.resolve(failState);
    }

    // 6. Start new in-flight fetch
    const requestUserId = normalizedUserId;
    const promise = (async () => {
      try {
        const raw = await fetcher();

        // If user changed or logged out while in flight, discard result
        if (this._currentUserId !== requestUserId) {
          return createDisabledCapabilitiesState(null);
        }

        const state = createCapabilitiesState(raw);
        this._currentResult = state;
        return state;
      } catch (err) {
        // If user changed or logged out while in flight, discard error
        if (this._currentUserId !== requestUserId) {
          return createDisabledCapabilitiesState(null);
        }

        // Cache the failure state with all-disabled states and mapped error
        // to prevent automatic retry loops for this user
        const failState = createDisabledCapabilitiesState(err);
        this._currentResult = failState;
        return failState;
      } finally {
        if (this._currentUserId === requestUserId) {
          this._currentPromise = null;
        }
      }
    })();

    this._currentPromise = promise;
    return promise;
  }
}

export function createAiCapabilitiesCache(options) {
  return new AiCapabilitiesCache(options);
}

export const aiCapabilitiesCache = new AiCapabilitiesCache();

export default aiCapabilitiesCache;
