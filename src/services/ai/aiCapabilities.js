/**
 * Pure frontend capability-gating helpers for AI features.
 *
 * Checks feature enablement for UX display only (hide/disable UI actions).
 * The backend remains the authority that enforces permissions and quotas.
 * No network calls, treats missing or malformed capability data as fully disabled.
 *
 * References:
 * - Implementation Plan §8.1
 * - Business Spec §19.2
 * - API Contract §2, §15.2
 */

export const AI_FEATURE_KEYS = Object.freeze([
  'aiChat',
  'rag',
  'personalTools',
  'copilot',
  'knowledge',
  'recommendations',
  'sentiment',
  'forecasting',
  'pricing',
  'handover',
  'aiAssistedReply',
]);

export const AI_FEATURE_KEYS_SET = Object.freeze(new Set(AI_FEATURE_KEYS));

/**
 * Validates whether a key is one of the recognized API §2 feature keys.
 */
export function isValidFeatureKey(key) {
  return typeof key === 'string' && AI_FEATURE_KEYS_SET.has(key);
}

/**
 * Checks whether a given AI feature is enabled.
 *
 * Rules:
 * 1. Accepts only the 11 feature keys defined in API §2. Unknown keys return false.
 * 2. Missing, null, undefined, or malformed capabilities return false for all features.
 * 3. Handles both full CapabilityResponse { schemaVersion: 1, features: { ... } }
 *    and direct features dictionary { [key]: { enabled, reasonCode } }.
 * 4. UX-only gate: backend still enforces authorization, quota, and policy.
 */
export function isFeatureEnabled(capabilities, key) {
  if (!isValidFeatureKey(key)) {
    return false;
  }

  if (!capabilities || typeof capabilities !== 'object' || Array.isArray(capabilities)) {
    return false;
  }

  const featuresMap =
    capabilities.features &&
    typeof capabilities.features === 'object' &&
    !Array.isArray(capabilities.features)
      ? capabilities.features
      : capabilities;

  const entry = featuresMap[key];
  if (entry === null || entry === undefined) {
    return false;
  }

  if (typeof entry === 'boolean') {
    return entry === true;
  }

  if (typeof entry === 'object' && !Array.isArray(entry)) {
    return entry.enabled === true;
  }

  return false;
}

/**
 * Extracts the reasonCode for a disabled or degraded feature.
 * Returns null if the feature is enabled, missing, or malformed.
 */
export function getFeatureReasonCode(capabilities, key) {
  if (!isValidFeatureKey(key)) {
    return null;
  }

  if (!capabilities || typeof capabilities !== 'object' || Array.isArray(capabilities)) {
    return null;
  }

  const featuresMap =
    capabilities.features &&
    typeof capabilities.features === 'object' &&
    !Array.isArray(capabilities.features)
      ? capabilities.features
      : capabilities;

  const entry = featuresMap[key];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return null;
  }

  return typeof entry.reasonCode === 'string' ? entry.reasonCode : null;
}

/**
 * Returns the enablement state and reasonCode for a single feature.
 */
export function getFeatureState(capabilities, key) {
  return {
    enabled: isFeatureEnabled(capabilities, key),
    reasonCode: getFeatureReasonCode(capabilities, key),
  };
}

/**
 * Returns a dictionary mapping every API §2 feature key to its state.
 * When capabilities is missing or invalid, all features are mapped to { enabled: false, reasonCode: null }.
 */
export function getAllFeatureStates(capabilities) {
  const states = {};
  for (const key of AI_FEATURE_KEYS) {
    states[key] = getFeatureState(capabilities, key);
  }
  return states;
}

/**
 * Safely extracts limits from a CapabilityResponse object.
 */
export function getCapabilityLimits(capabilities) {
  if (!capabilities || typeof capabilities !== 'object' || Array.isArray(capabilities)) {
    return {};
  }
  if (
    capabilities.limits &&
    typeof capabilities.limits === 'object' &&
    !Array.isArray(capabilities.limits)
  ) {
    return { ...capabilities.limits };
  }
  return {};
}

/**
 * Polling options for createPollingController() taken from the server's CapabilityResponse.limits
 * (pollingInitialMs / pollingMaxMs). A missing or invalid value is left out, so the controller falls back to
 * POLLING_CONFIG only when the server did not provide one.
 */
export function getPollingOptions(capabilities) {
  const limits = getCapabilityLimits(capabilities);
  const positive = (value) => Number.isInteger(value) && value > 0;
  const options = {};
  if (positive(limits.pollingInitialMs)) options.initialMs = limits.pollingInitialMs;
  if (positive(limits.pollingMaxMs)) options.maxMs = limits.pollingMaxMs;
  return options;
}
