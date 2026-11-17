/**
 * AI Core Service binding.
 *
 * Single point of binding for the AI API client to the application's Axios
 * HTTP client instance and Vite build-time environment variables.
 *
 * References:
 * - Implementation Plan §8.1, §8.3, §9 P1 FE
 * - API Contract §12
 */

import api from '@/lib/axios';
import { createAiApi } from '../ai/aiApi.js';
import { isAiBuildEnabled } from '../ai/aiFlags.js';

const aiEnabled = isAiBuildEnabled(import.meta.env);

export const aiService = createAiApi(api, { aiEnabled });

export const { getCapabilities, getMyUsage } = aiService;

export default aiService;
