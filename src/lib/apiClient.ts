import { auth } from './firebase';

/**
 * Returns a valid Firebase ID token.
 * If Firebase auth is ready and user is signed in, automatically retrieves
 * a valid (auto-refreshed) token and keeps localStorage in sync.
 */
export const getValidToken = async (forceRefresh = false): Promise<string | null> => {
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken(forceRefresh);
      localStorage.setItem('token', token);
      return token;
    } catch (e) {
      console.warn('Could not refresh Firebase token:', e);
    }
  }
  return localStorage.getItem('token');
};

/**
 * Enhanced fetch wrapper that:
 * 1. Attaches fresh Authorization bearer token
 * 2. If server returns 401 token_expired, automatically force-refreshes the token and retries
 */
export const apiFetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
  let token = await getValidToken();
  const headers = new Headers(init.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response = await fetch(input, { ...init, headers });

  if (response.status === 401) {
    try {
      const clone = response.clone();
      const body = await clone.json().catch(() => ({}));
      if (body.error === 'token_expired' || body.code === 'auth/id-token-expired') {
        console.log('Token expired on request, auto-refreshing token and retrying...');
        const freshToken = await getValidToken(true);
        if (freshToken) {
          headers.set('Authorization', `Bearer ${freshToken}`);
          response = await fetch(input, { ...init, headers });
        }
      }
    } catch (e) {
      console.error('Auto-refresh retry error:', e);
    }
  }

  return response;
};
