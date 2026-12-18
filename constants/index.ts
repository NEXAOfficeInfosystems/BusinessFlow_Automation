/** Page routes, relative to baseUrl. */
export const ROUTES = {
  login: '/OISSSO/login',
  suiteDashboard: '/OISSSO/dashboard',
  /** One route for every Business Flow page; the left menu does not change the URL. */
  businessFlow: '/OISBusinessFlow',
} as const;

/** API paths, shared by API clients and by the UI layer's network stubs. */
export const ENDPOINTS = {
  captcha: {
    validate: '/api/Captcha/validate',
    validateTurnstile: '/api/Captcha/validate-turnstile',
  },
  workflow: {
    dashboard: '/api/workflow/dashboard',
    executionHistory: '/api/workflow/executions/history',
  },
} as const;
