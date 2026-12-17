import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const env = { ...loadEnvLocal(), ...process.env };
const url = env.VITE_SUPABASE_URL;
const anonKey = env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.log('SKIP: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not found.');
  process.exit(0);
}

const anon = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const protectedTables = [
  'user_profiles',
  'businesses',
  'business_memberships',
  'business_settings',
  'sku_sequences',
  'product_categories',
  'products',
  'inventory_balances',
  'inventory_movements',
  'customers',
  'invoice_themes',
  'invoice_sequences',
  'invoices',
  'invoice_items',
  'invoice_payments',
  'invoice_audit_logs',
];

for (const table of protectedTables) {
  const { data, error } = await anon.from(table).select('*').limit(1);
  assert.ok(
    error !== null && (!data || data.length === 0),
    `Expected anon SELECT on ${table} to be denied, got data=${JSON.stringify(data)} error=${JSON.stringify(error)}`
  );
  console.log(`PASS: anon SELECT denied on public.${table} (${error.code || error.message})`);
}

const protectedRpcs = [
  ['create_business_workspace', { p_name: 'Probe Biz' }],
  ['record_inventory_movement', {
    p_business_id: '00000000-0000-0000-0000-000000000000',
    p_product_id: '00000000-0000-0000-0000-000000000000',
    p_movement_type: 'stock_in',
    p_quantity_delta: 1,
    p_reason: 'probe',
    p_client_request_id: '00000000-0000-0000-0000-000000000000',
  }],
  ['issue_invoice', {
    p_business_id: '00000000-0000-0000-0000-000000000000',
    p_invoice_id: '00000000-0000-0000-0000-000000000000',
    p_issue_request_id: '00000000-0000-0000-0000-000000000000',
  }],
];

for (const [fn, args] of protectedRpcs) {
  const { data, error } = await anon.rpc(fn, args);
  assert.ok(
    error !== null,
    `Expected anon RPC ${fn} to be denied, got data=${JSON.stringify(data)}`
  );
  console.log(`PASS: anon RPC denied on public.${fn} (${error.code || error.message})`);
}

console.log('\nLive hosted Supabase anon isolation check passed.');
