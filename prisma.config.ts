import 'dotenv/config';
import { definePrismaConfig } from 'prisma/config';
import { defineConfig as ormConfig, postgres17, postgresDriver } from '@prisma/orm-postgres/config';

export default definePrismaConfig({
  orm: ormConfig({
    contract: {
      path: './src/prisma/contract.prisma',
      requiredCapabilities: [...postgres17, ...postgresDriver],
    },
    db: {
      connection: process.env.DIRECT_URL ?? process.env.DATABASE_URL!,
    },
  }),
});
