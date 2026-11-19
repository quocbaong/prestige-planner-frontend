/**
 * Build-time AI feature flag evaluator.
 *
 * Checks whether AI features are enabled at build time via environment variables.
 * Fails closed (defaults to false) when missing, undefined, or not strictly 'true'.
 *
 * References:
 * - Implementation Plan §9 (capabilities and usage FE)
 * - API Contract §12
 */

export function isAiBuildEnabled(env) {
  return env?.VITE_AI_ENABLED === 'true';
}
