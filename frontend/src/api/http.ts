import { createApiClient } from './client';

// Il token di accesso vive solo in memoria: dopo un reload la sessione si ripristina con il cookie di refresh.
let accessToken: string | null = null;
let authFailureHandler: () => void = () => undefined;

export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};

export const getAccessToken = (): string | null => accessToken;

export const onAuthFailure = (handler: () => void): void => {
  authFailureHandler = handler;
};

export const api = createApiClient({
  baseURL: '/api/v1',
  getAccessToken: () => accessToken,
  setAccessToken: (token) => {
    accessToken = token;
  },
  onAuthFailure: () => authFailureHandler(),
});
