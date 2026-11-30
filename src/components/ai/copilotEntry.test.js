import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowCopilotEntry } from './copilotEntry.js';

describe('shouldShowCopilotEntry', () => {
  it('returns true for ORGANIZER when capabilities.features.copilot.enabled is true', () => {
    const capabilities = {
      schemaVersion: 1,
      features: {
        aiChat: { enabled: true, reasonCode: null },
        copilot: { enabled: true, reasonCode: null },
      },
    };
    assert.equal(shouldShowCopilotEntry('ORGANIZER', capabilities), true);
    assert.equal(shouldShowCopilotEntry('organizer', capabilities), true);
  });

  it('supports hook states shape and direct feature map', () => {
    assert.equal(
      shouldShowCopilotEntry('ORGANIZER', {
        states: { copilot: { enabled: true, reasonCode: null } },
      }),
      true
    );
    assert.equal(
      shouldShowCopilotEntry('ORGANIZER', {
        copilot: { enabled: true },
      }),
      true
    );
  });

  it('returns false for ATTENDEE, VENDOR, ADMIN, and missing roles even when copilot is enabled', () => {
    const capabilities = {
      schemaVersion: 1,
      features: {
        copilot: { enabled: true, reasonCode: null },
      },
    };
    assert.equal(shouldShowCopilotEntry('ATTENDEE', capabilities), false);
    assert.equal(shouldShowCopilotEntry('VENDOR', capabilities), false);
    assert.equal(shouldShowCopilotEntry('ADMIN', capabilities), false);
    assert.equal(shouldShowCopilotEntry('', capabilities), false);
    assert.equal(shouldShowCopilotEntry(null, capabilities), false);
    assert.equal(shouldShowCopilotEntry(undefined, capabilities), false);
  });

  it('returns false for ORGANIZER when copilot is disabled or missing', () => {
    assert.equal(
      shouldShowCopilotEntry('ORGANIZER', {
        schemaVersion: 1,
        features: {
          aiChat: { enabled: true, reasonCode: null },
          copilot: { enabled: false, reasonCode: 'FEATURE_DISABLED' },
        },
      }),
      false
    );
    assert.equal(
      shouldShowCopilotEntry('ORGANIZER', {
        schemaVersion: 1,
        features: { aiChat: { enabled: true } },
      }),
      false
    );
    assert.equal(shouldShowCopilotEntry('ORGANIZER', null), false);
    assert.equal(shouldShowCopilotEntry('ORGANIZER', undefined), false);
    assert.equal(shouldShowCopilotEntry('ORGANIZER', []), false);
  });
});
