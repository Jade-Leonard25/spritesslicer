
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';

import { db } from '../db/db';

const googleClientId = import.meta.env.GOOGLE_CLIENT_ID;
const googleClientSecret = import.meta.env.GOOGLE_CLIENT_SECRET;

export const auth = betterAuth({
  appName: 'FrameSlice',

  baseURL: import.meta.env.BETTER_AUTH_URL,

  basePath: '/api/auth',

  secret: import.meta.env.BETTER_AUTH_SECRET,

  database: drizzleAdapter(db, {
    provider: 'pg',
  }),

  socialProviders:
    googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
            redirectURI:
              'https://sprite-slicer-tools.netlify.app/api/auth/callback/google',
          },
        }
      : {},

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },

  trustedOrigins: [
    'http://localhost:4321',
    'https://spritesslicer.vercel.app',
    'https://dashboard-spriteslicer.vercel.app',
    'https://sprite-slicer-tools.netlify.app',
  ],
});
