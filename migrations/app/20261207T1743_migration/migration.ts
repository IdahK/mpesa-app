#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/4b7708cb2fdf59e0700b9a16325979d484b40a2b126131a3cdc6d5dffe0a3fa0/contract';
import startContract from '../../snapshots/4b7708cb2fdf59e0700b9a16325979d484b40a2b126131a3cdc6d5dffe0a3fa0/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/a555d9b5377eb0b477110588a41280c8de0220e26ead388c80dd80fe36558864/contract';
import endContract from '../../snapshots/a555d9b5377eb0b477110588a41280c8de0220e26ead388c80dd80fe36558864/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropColumn({ schema: 'public', table: 'MpesaConfig', column: 'consumerKey' }),
      this.dropColumn({ schema: 'public', table: 'MpesaConfig', column: 'consumerSecret' }),
      this.dropColumn({ schema: 'public', table: 'MpesaConfig', column: 'passkey' }),
      this.alterColumnType({
        schema: 'public',
        table: 'Transaction',
        column: 'amount',
        type: 'int4',
        using: 'ROUND("amount")::integer',
      }),
      // Supabase enables RLS by default; contract expects it off without @@rls.
      this.disableRowLevelSecurity({ schema: 'public', table: 'CallbackLog' }),
      this.disableRowLevelSecurity({ schema: 'public', table: 'MpesaConfig' }),
      this.disableRowLevelSecurity({ schema: 'public', table: 'Transaction' }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
