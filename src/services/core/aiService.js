/**
 * AI Core Service binding.
 *
 * Single point of binding for the AI API client and AI Chat API client
 * to the application's Axios HTTP client instance and Vite build-time environment variables.
 *
 * References:
 * - Implementation Plan §8.1, §8.3, §9 (AI FE)
 * - API Contract §3, §12
 */

import api from '@/lib/axios';
import { createAiApi } from '../ai/aiApi.js';
import { createAiChatApi, mapAiMessage } from '../ai/aiChatApi.js';
import { createAiKnowledgeApi } from '../ai/aiKnowledgeApi.js';
import { isAiBuildEnabled } from '../ai/aiFlags.js';

const aiEnabled = isAiBuildEnabled(import.meta.env);

export const aiService = createAiApi(api, { aiEnabled });
export const aiChatService = createAiChatApi(api, { aiEnabled });
export const aiChatApi = aiChatService;
export const aiKnowledgeApi = createAiKnowledgeApi(api, { aiEnabled });

aiService.chat = aiChatService;
aiService.knowledge = aiKnowledgeApi;

export { mapAiMessage };

export const { getCapabilities, getMyUsage } = aiService;

export const {
  createConversation,
  listAiConversations,
  getConversation,
  listMessages,
  sendMessage,
  getRun,
  retryRun,
  cancelRun,
  archiveConversation,
} = aiChatService;

export default aiService;
