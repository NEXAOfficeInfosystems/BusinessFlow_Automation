/** Page routes, relative to baseUrl. */
export const ROUTES = {
  login: '/OISSSO/login',
  suiteDashboard: '/OISSSO/dashboard',
} as const;

/** API paths, shared by API clients and by the UI layer's network stubs. */
export const ENDPOINTS = {
  captcha: {
    validate: '/api/Captcha/validate',
    validateTurnstile: '/api/Captcha/validate-turnstile',
  },
} as const;
