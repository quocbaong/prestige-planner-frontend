import api from '@/lib/axios';
import { createUpgradeRequestApi } from './upgradeRequestApi.js';

export const upgradeRequestService = createUpgradeRequestApi(api);

export default upgradeRequestService;
