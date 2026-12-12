import { defineConfig } from 'prisma/config';
// Load .env explicitly with node --env-file; never embed a connection string here.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});
