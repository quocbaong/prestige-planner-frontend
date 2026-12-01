# AI Contract Fixtures

These files are contract fixtures, not live integration; live integration is not claimed until BE-05/BE-09 and BE-18 are verified through the Gateway.

Source repository: `prestige-planner-backend/ai-service/contracts`
Source commit: `f72db21f80c02f8f4ed54ac6308a4dd6a5e49071` (with BE-01 P3 knowledge/citation contract additions mirrored from `prestige-planner-backend/ai-service/contracts`)

The fixtures copied (unmodified) here are:
- `ai-send-message.example.json`
- `ai-status-failed.example.json`
- `history-redacted.example.json`
- `ai-message-redacted.example.json`
- `terminal-cancelled.example.json`
- `ai-input-invalid.example.json`
- `capabilities-personal-tools-disabled.example.json`
- `usage-me.example.json`
- `document-summary.example.json`
- `document-detail.example.json`
- `knowledge-job.example.json`
- `reindex-accepted.example.json`
- `citation-withdrawn.example.json`
- `ai-history-citations.example.json`
- `ai-answer-insufficient-evidence.example.json`

P5 Organizer Copilot & AI settings contract fixtures (mirrored from `prestige-planner-backend/ai-service/contracts`):
- `copilot-admin-settings-get.example.json`
- `copilot-admin-settings-post.example.json`
- `copilot-announcement.example.json`
- `copilot-artifact-expired.example.json`
- `copilot-banner-quota.example.json`
- `copilot-banner.example.json`
- `copilot-cancelled.example.json`
- `copilot-checklist.example.json`
- `copilot-description.example.json`
- `copilot-event-draft.example.json`
- `copilot-failed.example.json`
- `copilot-image-system-quota.example.json`
- `copilot-marketing-email.example.json`
- `copilot-marketing-social.example.json`
- `copilot-queued.example.json`
- `copilot-retry-accepted.example.json`
- `copilot-schedule.example.json`
- `copilot-settings-invalid.example.json`
- `copilot-timeline.example.json`

They are committed contract examples used purely for local unit and state model testing. They do not represent or assert live network integration. Live integration is not claimed until BE-05/BE-09 and BE-18 are verified through the Gateway.
