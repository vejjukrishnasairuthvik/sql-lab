import { buildCrm } from './crm';
import { buildEcommerce } from './ecommerce';
import { buildSaas } from './saas';
import type { DatasetDef, DatasetKey, Variant } from './types';

export interface DatasetMeta {
  key: DatasetKey;
  label: string;
  tagline: string;
  build: (variant: Variant) => DatasetDef;
}

export const DATASET_META: DatasetMeta[] = [
  { key: 'ecommerce', label: 'E-commerce & Orders', tagline: 'users · products · orders · order_items', build: buildEcommerce },
  { key: 'saas', label: 'SaaS Subscriptions & Events', tagline: 'accounts · plans · subscriptions · product_events · invoices', build: buildSaas },
  { key: 'crm', label: 'CRM & Campaign Analytics', tagline: 'subscribers · campaigns · sends · clicks · unsubscribes', build: buildCrm },
];

const cache = new Map<string, DatasetDef>();

export function getDataset(key: DatasetKey, variant: Variant): DatasetDef {
  const id = `${key}:${variant}`;
  let d = cache.get(id);
  if (!d) {
    const meta = DATASET_META.find((m) => m.key === key);
    if (!meta) throw new Error(`Unknown dataset ${key}`);
    d = meta.build(variant);
    cache.set(id, d);
  }
  return d;
}

export function datasetLabel(key: DatasetKey): string {
  return DATASET_META.find((m) => m.key === key)?.label ?? key;
}
