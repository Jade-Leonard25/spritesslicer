export {};

declare global {
  interface SessionUser {
    id: string;
    email: string;
    name: string;
  }

  interface ApiEnv {
    Bindings: {
      DB: D1Database;
      SESSION_SIGNING_KEY: string;
      CORS_ALLOWED_ORIGINS: string;
    };
    Variables: {
      user: SessionUser | null;
    };
  }
}
