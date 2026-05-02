// This file runs before any test files are collected/imported.
// It sets all required environment variables so that env.ts validation
// does not call process.exit(1) during module load.
process.env.DASHBOARD_SECRET = 'a'.repeat(32)
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
process.env.REDIS_URL = 'redis://localhost:6379'
process.env.AIRPROXY_ROTATE_URL = 'http://localhost:9999/rotate'
process.env.AIRPROXY_HOST = 'localhost'
process.env.AIRPROXY_PORT = '8080'
process.env.AIRPROXY_USERNAME = 'user'
process.env.AIRPROXY_PASSWORD = 'pass'
process.env.ACTIVE_HOURS_START = '8'
process.env.ACTIVE_HOURS_END = '22'
