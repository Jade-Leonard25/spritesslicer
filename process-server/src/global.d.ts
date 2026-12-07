export {};

declare global {
  interface SessionUser {
    id: string;
    email: string;
    name: string;
    username: string | null;
  }

  interface ApiEnv {
    Bindings: {
      DB: D1Database;
      BETTER_AUTH_SECRET: string;
      BETTER_AUTH_URL: string;
      GOOGLE_CLIENT_ID?: string;
      GOOGLE_CLIENT_SECRET?: string;
      GITHUB_CLIENT_ID?: string;
      GITHUB_CLIENT_SECRET?: string;
      CORS_ALLOWED_ORIGINS: string;
    };
    Variables: {
      user: SessionUser | null;
    };
  }
}
