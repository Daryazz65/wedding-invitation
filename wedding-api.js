'use strict';

function createWeddingApi(settings) {
  if (!settings?.apiUrl || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(settings.publishableKey || '')) {
    return null;
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(settings.apiUrl)) return null;
  const url = new URL(settings.apiUrl);

  async function request(path, body, session) {
    const headers = { apikey: settings.publishableKey, 'Content-Type': 'application/json' };
    if (session) headers.Authorization = `Bearer ${session}`;
    const response = await fetch(url.origin + path, {
      method: 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout?.(12000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error('Wedding API request failed');
      error.status = response.status;
      error.code = data?.code;
      throw error;
    }
    return data;
  }

  return {
    rpc: (procedure, values, session) => request(`/rest/v1/rpc/${procedure}`, values, session),
    signIn: (email, password) => request('/auth/v1/token?grant_type=password', { email, password }),
    signOut: session => request('/auth/v1/logout?scope=local', undefined, session),
  };
}
