import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 45000,
    hookTimeout: 60000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'file:./test.db?connection_limit=1',
      JWT_SECRET: 'test-jwt-secret',
      QR_SECRET: 'test-qr-secret',
      FRONTEND_URL: 'http://localhost:5173',
      BACKEND_URL: 'http://localhost:4000',
    },
  },
});
