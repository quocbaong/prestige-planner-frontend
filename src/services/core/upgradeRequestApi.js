function buildUpgradeFormData(data, file) {
  const formData = new FormData();
  formData.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }));
  if (file !== undefined && file !== null) {
    formData.append('document', file);
  }
  return formData;
}

function buildListParams({ status, page, size } = {}) {
  const params = {};
  if (status !== undefined && status !== null && status !== '') {
    params.status = status;
  }
  if (page !== undefined && page !== null) {
    params.page = page;
  }
  if (size !== undefined && size !== null) {
    params.size = size;
  }
  return params;
}

function unwrapLatestResponse(response) {
  if (!response || response.status === 204 || response.data === undefined || response.data === null || response.data === '') {
    return null;
  }
  return response.data;
}

function parseFilenameFromDisposition(disposition) {
  if (typeof disposition !== 'string' || !disposition.trim()) {
    return 'document';
  }
  const utf8Match = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      return utf8Match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  const plainMatch = disposition.match(/filename\s*=\s*"?([^";]+)"?/i);
  if (plainMatch && plainMatch[1]) {
    return plainMatch[1].trim();
  }
  return 'document';
}

const MULTIPART_CONFIG = {
  headers: { 'Content-Type': 'multipart/form-data' },
};

export function createUpgradeRequestApi(http) {
  if (!http || typeof http.get !== 'function') {
    throw new Error('http client with get() method is required to createUpgradeRequestApi');
  }

  return {
    async submitUpgradeRequest(data, file) {
      const formData = buildUpgradeFormData(data, file);
      const response = await http.post('/users/me/upgrade-requests', formData, MULTIPART_CONFIG);
      return response?.data ?? null;
    },

    async getMyLatestUpgradeRequest() {
      const response = await http.get('/users/me/upgrade-requests/latest');
      return unwrapLatestResponse(response);
    },

    async updateUpgradeRequest(id, data, file) {
      const formData = buildUpgradeFormData(data, file);
      const response = await http.put(`/users/me/upgrade-requests/${id}`, formData, MULTIPART_CONFIG);
      return response?.data ?? null;
    },

    async withdrawUpgradeRequest(id) {
      const response = await http.post(`/users/me/upgrade-requests/${id}/withdraw`);
      return response?.data ?? null;
    },

    async listUpgradeRequests(params = {}) {
      const response = await http.get('/admin/upgrade-requests', {
        params: buildListParams(params),
      });
      return response?.data ?? null;
    },

    async getUpgradeRequest(id) {
      const response = await http.get(`/admin/upgrade-requests/${id}`);
      return response?.data ?? null;
    },

    async approveUpgradeRequest(id) {
      const response = await http.post(`/admin/upgrade-requests/${id}/approve`);
      return response?.data ?? null;
    },

    async rejectUpgradeRequest(id, note) {
      const response = await http.post(`/admin/upgrade-requests/${id}/reject`, { note });
      return response?.data ?? null;
    },

    async fetchUpgradeRequestDocument(id) {
      const response = await http.get(`/admin/upgrade-requests/${id}/document`, {
        responseType: 'blob',
      });
      const headers = response?.headers || {};
      const headerContentType = headers['content-type'] || headers['Content-Type'];
      const disposition = headers['content-disposition'] || headers['Content-Disposition'];
      const rawData = response?.data;
      const contentType = headerContentType || rawData?.type || 'application/octet-stream';
      const blob = rawData instanceof Blob
        ? (rawData.type || !headerContentType ? rawData : new Blob([rawData], { type: headerContentType }))
        : new Blob([rawData ?? ''], { type: contentType });
      const filename = parseFilenameFromDisposition(disposition);
      return { blob, contentType, filename };
    },

    async submitRoleRevocation(reason) {
      const response = await http.post('/users/me/role-revocation-requests', { reason });
      return response?.data ?? null;
    },

    async getMyLatestRoleRevocation() {
      const response = await http.get('/users/me/role-revocation-requests/latest');
      return unwrapLatestResponse(response);
    },

    async withdrawRoleRevocation(id) {
      const response = await http.post(`/users/me/role-revocation-requests/${id}/withdraw`);
      return response?.data ?? null;
    },

    async listRoleRevocations(params = {}) {
      const response = await http.get('/admin/role-revocation-requests', {
        params: buildListParams(params),
      });
      return response?.data ?? null;
    },

    async getRoleRevocation(id) {
      const response = await http.get(`/admin/role-revocation-requests/${id}`);
      return response?.data ?? null;
    },

    async getRoleRevocationObligations(id) {
      const response = await http.get(`/admin/role-revocation-requests/${id}/obligations`);
      return response?.data ?? null;
    },

    async approveRoleRevocation(id) {
      const response = await http.post(`/admin/role-revocation-requests/${id}/approve`);
      return response?.data ?? null;
    },

    async rejectRoleRevocation(id, note) {
      const response = await http.post(`/admin/role-revocation-requests/${id}/reject`, { note });
      return response?.data ?? null;
    },
  };
}

export default createUpgradeRequestApi;
