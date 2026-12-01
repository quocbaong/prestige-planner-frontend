import { isFeatureEnabled } from '../../services/ai/aiCapabilities.js';

/**
 * Determines whether the 'Mở Copilot tạo sự kiện' entry should be shown
 * in the Chat AI tab.
 *
 * Only ORGANIZER users see it, and only when the `copilot` capability is enabled.
 * Fails closed for any other role or missing/malformed capabilities.
 */
export function shouldShowCopilotEntry(role, capabilities) {
  if (typeof role !== 'string' || role.trim().toUpperCase() !== 'ORGANIZER') {
    return false;
  }

  if (!capabilities || typeof capabilities !== 'object' || Array.isArray(capabilities)) {
    return false;
  }

  const target =
    capabilities.states &&
    typeof capabilities.states === 'object' &&
    !Array.isArray(capabilities.states)
      ? capabilities.states
      : capabilities;

  return isFeatureEnabled(target, 'copilot');
}
