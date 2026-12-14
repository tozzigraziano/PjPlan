import { createApiClient, type ApiMutationMethod } from './client';

// Il token di accesso vive solo in memoria: dopo un reload la sessione si ripristina con il cookie di refresh.
let accessToken: string | null = null;
let authFailureHandler: () => void = () => undefined;
const mutationListeners = new Set<(method: ApiMutationMethod, url: string) => void>();

export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};

export const getAccessToken = (): string | null => accessToken;

export const onAuthFailure = (handler: () => void): void => {
  authFailureHandler = handler;
};

/** Registra un ascoltatore delle scritture riuscite (POST/PUT/DELETE); restituisce la funzione per annullarlo. */
export function onApiMutation(listener: (method: ApiMutationMethod, url: string) => void): () => void {
  mutationListeners.add(listener);
  return () => mutationListeners.delete(listener);
}

export const api = createApiClient({
  baseURL: '/api/v1',
  getAccessToken: () => accessToken,
  setAccessToken: (token) => {
    accessToken = token;
  },
  onAuthFailure: () => authFailureHandler(),
  onMutation: (method, url) => mutationListeners.forEach((listener) => listener(method, url)),
});
