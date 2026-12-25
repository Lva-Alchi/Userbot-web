import { defineConfig } from 'vitest/config'
import swc from 'unplugin-swc'

export default defineConfig({
  root: __dirname,
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: {
        target: 'es2022',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  test: {
    include: ['src/**/*.spec.ts'],
    environment: 'node',
    globals: true,
    testTimeout: 20000,
    hookTimeout: 30000,
    pool: 'forks',
    fileParallelism: false,
    setupFiles: ['./src/test-setup.ts'],
  },
})
