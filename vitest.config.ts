import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['server/**/*.vitest.test.mjs', 'public/**/*.vitest.test.mjs'],
    coverage: {
      provider: 'v8',
      include: [
        'server/admin-auth.mjs',
        'server/tournaments.mjs',
        'server/customer-auth.mjs',
        'public/js/admin/auth.js',
        'public/js/admin/courts.js',
        'public/js/admin/hours.js',
        'public/js/admin/products.js',
        'public/js/facilities.js'
      ],
      reporter: ['text', 'text-summary', 'html', 'json', 'json-summary']
    }
  }
});
