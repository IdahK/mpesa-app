#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4b7708cb2fdf59e0700b9a16325979d484b40a2b126131a3cdc6d5dffe0a3fa0/contract';
import endContract from '../../snapshots/4b7708cb2fdf59e0700b9a16325979d484b40a2b126131a3cdc6d5dffe0a3fa0/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'CallbackLog',
        columns: [
          col('checkoutRequestId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('payload', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('processed', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'MpesaConfig',
        columns: [
          col('callbackUrl', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('consumerKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('consumerSecret', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('environment', 'text', {
            notNull: true,
            default: lit('sandbox'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('passkey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('shortCode', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('transactionType', 'text', {
            notNull: true,
            default: lit('CustomerPayBillOnline'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Transaction',
        columns: [
          col('accountReference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('amount', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('checkoutRequestId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('configId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantRequestId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('mpesaReceiptNumber', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('phoneNumber', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rawCallback', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('resultCode', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('resultDesc', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('transactionDate', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Transaction',
        constraint: 'Transaction_checkoutRequestId_key',
        columns: ['checkoutRequestId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Transaction',
        constraint: 'Transaction_merchantRequestId_key',
        columns: ['merchantRequestId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Transaction',
        constraint: 'Transaction_mpesaReceiptNumber_key',
        columns: ['mpesaReceiptNumber'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Transaction',
        index: 'Transaction_configId_idx_4b01acb6',
        columns: ['configId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Transaction',
        foreignKey: {
          name: 'Transaction_configId_fkey',
          columns: ['configId'],
          references: { schema: 'public', table: 'MpesaConfig', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
