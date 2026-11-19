/**
 * AI Service API client factory.
 *
 * Provides a Gateway-only HTTP client wrapper for the AI capabilities and usage endpoints.
 * Enforces fail-closed behavior, client-side input validation, capability fallback,
 * and safe error mapping without leaking raw server text or credentials.
 *
 * References:
 * - Implementation Plan §8.1, §8.3, §9 (capabilities and usage FE)
 * - API Contract §2, §4, §9, §15.4
 * - Business Spec §19.2
 */

import {
  AI_FEATURE_KEYS,
  getAllFeatureStates,
  getCapabilityLimits,
} from './aiCapabilities.js';
import { mapAiError } from './aiErrors.js';

const VALID_PERIODS = Object.freeze(new Set(['DAY', 'MONTH']));

function createAiError(rawError) {
  const mapped = mapAiError(rawError);
  const error = new Error(mapped.message);
  error.name = 'AiApiError';
  Object.assign(error, mapped);
  return error;
}

function createDisabledFeatures(reasonCode = 'AI_DISABLED') {
  const features = {};
  for (const key of AI_FEATURE_KEYS) {
    features[key] = { enabled: false, reasonCode };
  }
  return features;
}

function isValidCapabilityResponse(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return false;
  }
  if (data.schemaVersion !== 1) {
    return false;
  }
  if (!data.features || typeof data.features !== 'object' || Array.isArray(data.features)) {
    return false;
  }
  for (const key of AI_FEATURE_KEYS) {
    const entry = data.features[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return false;
    }
    if (typeof entry.enabled !== 'boolean') {
      return false;
    }
  }
  return true;
}

export function createAiApi(httpClient, { aiEnabled = false } = {}) {
  if (!httpClient || typeof httpClient.get !== 'function') {
    throw new Error('httpClient with get() method is required to createAiApi');
  }

  const isEnabled = aiEnabled === true;

  return {
    async getCapabilities() {
      if (!isEnabled) {
        return {
          schemaVersion: 1,
          features: createDisabledFeatures('AI_DISABLED'),
          limits: {},
        };
      }

      try {
        const response = await httpClient.get('/ai/capabilities');
        const data = response?.data;

        if (!isValidCapabilityResponse(data)) {
          return {
            schemaVersion: 1,
            features: getAllFeatureStates(null),
            limits: getCapabilityLimits(data),
          };
        }

        return data;
      } catch (error) {
        throw createAiError(error);
      }
    },

    async getMyUsage(period = 'DAY') {
      if (!VALID_PERIODS.has(period)) {
        throw createAiError({
          code: 'AI_INPUT_INVALID',
          status: 422,
          details: [{ field: 'period', reason: `Invalid period '${period}'. Must be 'DAY' or 'MONTH'.` }],
        });
      }

      try {
        const response = await httpClient.get('/ai/usage/me', {
          params: { period },
        });
        return response?.data;
      } catch (error) {
        throw createAiError(error);
      }
    },
  };
}

export default createAiApi;
