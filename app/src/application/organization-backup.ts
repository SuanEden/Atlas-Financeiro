import { readPatterns } from './category-patterns';
import { readKeywordRules } from './keyword-rules';
import { readOverrides } from './category-overrides';
import { readBankRefundLinks } from './bank-refund-links';
import { readRemovedAccounts } from './removed-accounts';

const readers = {
  'nexo:category-patterns:v1:': readPatterns,
  'nexo:keyword-rules:v1:': readKeywordRules,
  'nexo:category-overrides:v1:': readOverrides,
  'nexo:bank-refunds:v1:': readBankRefundLinks,
  'nexo:removed-accounts:v1:': readRemovedAccounts,
};

export function collectOrganizationBackup(storage: Pick<Storage, 'getItem'>, scope: string) {
  return Object.fromEntries(Object.entries(readers).map(([prefix, read]) => [prefix, read(storage, scope)]));
}

export function organizationStorageEntries(value: unknown, scope: string): [string, string][] {
  const prefixes = Object.keys(readers);
  if (!value || typeof value !== 'object' || Object.keys(value).sort().join(',') !== prefixes.sort().join(',')) {
    throw new Error('Seção de organização financeira inválida.');
  }
  const rows = value as Record<string, unknown>;
  const storage = { getItem: (key: string) => JSON.stringify(rows[key.slice(0, -scope.length)]) ?? null };
  return Object.entries(readers).map(([prefix, read]) => {
    if (!Array.isArray(rows[prefix])) throw new Error('Histórico de organização financeira inválido.');
    return [prefix + scope, JSON.stringify(read(storage, scope))];
  });
}
