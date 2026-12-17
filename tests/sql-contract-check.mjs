import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(repoRoot, 'supabase', 'migrations');

const EXPECTED_MIGRATIONS = [
  '20261218000100_core_identity_workspaces.sql',
  '20261218000200_catalog_and_inventory.sql',
  '20261218000300_customers_themes_invoicing.sql',
  '20261218000400_storage_buckets_and_policies.sql',
];

const EXPECTED_TABLES = [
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

const EXPECTED_RPCS = [
  {
    name: 'create_business_workspace',
    params: ['uuid', 'text'].length ? null : null,
    sig: /CREATE OR REPLACE FUNCTION public\.create_business_workspace\([\s\S]*?p_name\s+text[\s\S]*?p_legal_name\s+text DEFAULT NULL[\s\S]*?p_slug\s+text DEFAULT NULL[\s\S]*?p_currency_code\s+text DEFAULT 'INR'[\s\S]*?p_financial_year_type\s+text DEFAULT 'apr_mar'[\s\S]*?p_sku_prefix\s+text DEFAULT 'SKU-'[\s\S]*?p_invoice_prefix\s+text DEFAULT 'INV'[\s\S]*?\)\s+RETURNS public\.businesses/i,
    grantSig: 'create_business_workspace(text, text, text, text, text, text, text)',
  },
  {
    name: 'set_default_business',
    sig: /CREATE OR REPLACE FUNCTION public\.set_default_business\(\s*p_business_id\s+uuid\s*\)\s+RETURNS uuid/i,
    grantSig: 'set_default_business(uuid)',
  },
  {
    name: 'update_business',
    sig: /CREATE OR REPLACE FUNCTION public\.update_business\(\s*p_business_id\s+uuid,\s*p_payload\s+jsonb\s*\)\s+RETURNS public\.businesses/i,
    grantSig: 'update_business(uuid, jsonb)',
  },
  {
    name: 'update_business_settings',
    sig: /CREATE OR REPLACE FUNCTION public\.update_business_settings\(\s*p_business_id\s+uuid,\s*p_payload\s+jsonb\s*\)\s+RETURNS public\.business_settings/i,
    grantSig: 'update_business_settings(uuid, jsonb)',
  },
  {
    name: 'list_business_members',
    sig: /CREATE OR REPLACE FUNCTION public\.list_business_members\(\s*p_business_id\s+uuid\s*\)\s+RETURNS TABLE\s*\(\s*membership_id\s+uuid,\s*user_id\s+uuid,\s*email\s+text,\s*full_name\s+text,\s*role\s+text,\s*status\s+text,\s*created_at\s+timestamptz\s*\)/i,
    grantSig: 'list_business_members(uuid)',
  },
  {
    name: 'manage_business_membership',
    sig: /CREATE OR REPLACE FUNCTION public\.manage_business_membership\(\s*p_business_id\s+uuid,\s*p_action\s+text,\s*p_target_user_id\s+uuid DEFAULT NULL,\s*p_target_email\s+text DEFAULT NULL,\s*p_role\s+text DEFAULT 'staff'\s*\)\s+RETURNS public\.business_memberships/i,
    grantSig: 'manage_business_membership(uuid, text, uuid, text, text)',
  },
  {
    name: 'record_inventory_movement',
    sig: /CREATE OR REPLACE FUNCTION public\.record_inventory_movement\(\s*p_business_id\s+uuid,\s*p_product_id\s+uuid,\s*p_movement_type\s+text,\s*p_quantity_delta\s+numeric,\s*p_reason\s+text,\s*p_client_request_id\s+uuid\s*\)\s+RETURNS public\.inventory_movements/i,
    grantSig: 'record_inventory_movement(uuid, uuid, text, numeric, text, uuid)',
  },
  {
    name: 'update_low_stock_threshold',
    sig: /CREATE OR REPLACE FUNCTION public\.update_low_stock_threshold\(\s*p_business_id\s+uuid,\s*p_product_id\s+uuid,\s*p_low_stock_threshold\s+numeric\s*\)\s+RETURNS public\.inventory_balances/i,
    grantSig: 'update_low_stock_threshold(uuid, uuid, numeric)',
  },
  {
    name: 'archive_product',
    sig: /CREATE OR REPLACE FUNCTION public\.archive_product\(\s*p_business_id\s+uuid,\s*p_product_id\s+uuid\s*\)\s+RETURNS public\.products/i,
    grantSig: 'archive_product(uuid, uuid)',
  },
  {
    name: 'save_invoice_draft',
    sig: /CREATE OR REPLACE FUNCTION public\.save_invoice_draft\(\s*p_business_id\s+uuid,\s*p_payload\s+jsonb,\s*p_invoice_id\s+uuid DEFAULT NULL\s*\)\s+RETURNS public\.invoices/i,
    grantSig: 'save_invoice_draft(uuid, jsonb, uuid)',
  },
  {
    name: 'delete_invoice_draft',
    sig: /CREATE OR REPLACE FUNCTION public\.delete_invoice_draft\(\s*p_business_id\s+uuid,\s*p_invoice_id\s+uuid\s*\)\s+RETURNS void/i,
    grantSig: 'delete_invoice_draft(uuid, uuid)',
  },
  {
    name: 'issue_invoice',
    sig: /CREATE OR REPLACE FUNCTION public\.issue_invoice\(\s*p_business_id\s+uuid,\s*p_invoice_id\s+uuid,\s*p_issue_request_id\s+uuid\s*\)\s+RETURNS public\.invoices/i,
    grantSig: 'issue_invoice(uuid, uuid, uuid)',
  },
  {
    name: 'record_invoice_payment',
    sig: /CREATE OR REPLACE FUNCTION public\.record_invoice_payment\(\s*p_business_id\s+uuid,\s*p_invoice_id\s+uuid,\s*p_amount\s+numeric,\s*p_payment_date\s+date,\s*p_payment_method\s+text,\s*p_reference_number\s+text DEFAULT NULL,\s*p_notes\s+text DEFAULT NULL,\s*p_client_request_id\s+uuid DEFAULT gen_random_uuid\(\)\s*\)\s+RETURNS public\.invoice_payments/i,
    grantSig: 'record_invoice_payment(uuid, uuid, numeric, date, text, text, text, uuid)',
  },
  {
    name: 'cancel_invoice',
    sig: /CREATE OR REPLACE FUNCTION public\.cancel_invoice\(\s*p_business_id\s+uuid,\s*p_invoice_id\s+uuid,\s*p_reason\s+text,\s*p_confirm_restore_stock\s+boolean,\s*p_cancel_request_id\s+uuid\s*\)\s+RETURNS public\.invoices/i,
    grantSig: 'cancel_invoice(uuid, uuid, text, boolean, uuid)',
  },
  {
    name: 'set_default_invoice_theme',
    sig: /CREATE OR REPLACE FUNCTION public\.set_default_invoice_theme\(\s*p_business_id\s+uuid,\s*p_theme_id\s+uuid\s*\)\s+RETURNS public\.invoice_themes/i,
    grantSig: 'set_default_invoice_theme(uuid, uuid)',
  },
];

let checksPassed = 0;
function check(label, fn) {
  fn();
  checksPassed += 1;
  console.log(`PASS: ${label}`);
}

// 1. Check migration files exist and are ordered
const actualFiles = fs
  .readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort();

check('Ordered migration files exist', () => {
  assert.deepEqual(actualFiles, EXPECTED_MIGRATIONS);
});

const sqlByFile = Object.fromEntries(
  actualFiles.map((file) => [file, fs.readFileSync(path.join(migrationsDir, file), 'utf8')])
);
const allSql = actualFiles.map((file) => sqlByFile[file]).join('\n\n');

// 2. Check all 16 tables exist and have RLS enabled
for (const table of EXPECTED_TABLES) {
  check(`Table public.${table} exists and enables RLS`, () => {
    const createRegex = new RegExp(`CREATE TABLE public\\.${table}\\s*\\(`, 'i');
    const rlsRegex = new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`, 'i');
    const revokeRegex = new RegExp(
      `REVOKE ALL ON TABLE public\\.${table} FROM PUBLIC, anon, authenticated;`,
      'i'
    );
    const serviceRoleRegex = new RegExp(
      `GRANT ALL ON TABLE public\\.${table} TO postgres, service_role;`,
      'i'
    );
    assert.match(allSql, createRegex, `Missing CREATE TABLE for ${table}`);
    assert.match(allSql, rlsRegex, `Missing ENABLE ROW LEVEL SECURITY for ${table}`);
    assert.match(allSql, revokeRegex, `Missing REVOKE ALL for ${table}`);
    assert.match(allSql, serviceRoleRegex, `Missing service_role GRANT ALL for ${table}`);
  });
}

// 3. Check prohibited patterns
check('Zero EVENT TRIGGER statements', () => {
  assert.doesNotMatch(allSql, /\bEVENT\s+TRIGGER\b/i);
});

check('Zero FORCE ROW LEVEL SECURITY on businesses or business_memberships', () => {
  assert.doesNotMatch(allSql, /FORCE\s+ROW\s+LEVEL\s+SECURITY/i);
});

check('Zero anon grants or anon policies', () => {
  assert.doesNotMatch(allSql, /\bGRANT\b[\s\S]*?\bTO\b[^;]*\banon\b/i);
  assert.doesNotMatch(allSql, /\bCREATE POLICY\b[\s\S]*?\bTO\s+(?:PUBLIC|anon)\b/i);
});

// 4. Check all 15 RPCs + privilege grants
for (const rpc of EXPECTED_RPCS) {
  check(`RPC public.${rpc.name} signature and grants`, () => {
    assert.match(allSql, rpc.sig, `Signature mismatch for ${rpc.name}`);
    const escapedSig = rpc.grantSig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const revokeRe = new RegExp(
      `REVOKE ALL ON FUNCTION public\\.${escapedSig} FROM PUBLIC, anon;`,
      'i'
    );
    const grantRe = new RegExp(
      `GRANT EXECUTE ON FUNCTION public\\.${escapedSig} TO authenticated, service_role, postgres;`,
      'i'
    );
    assert.match(allSql, revokeRe, `Missing REVOKE for ${rpc.name}`);
    assert.match(allSql, grantRe, `Missing GRANT EXECUTE for ${rpc.name}`);
  });
}

// 5. Check every SECURITY DEFINER function has SET search_path TO 'pg_catalog', 'public'
check('All SECURITY DEFINER functions set search_path TO pg_catalog, public', () => {
  const fnBlocks = allSql.match(/CREATE OR REPLACE FUNCTION[\s\S]*?LANGUAGE (?:plpgsql|sql)[\s\S]*?AS \$\$/gi) || [];
  assert.ok(fnBlocks.length > 0, 'Expected function definitions');
  for (const header of fnBlocks) {
    if (/SECURITY DEFINER/i.test(header)) {
      assert.match(
        header,
        /SET search_path TO 'pg_catalog', 'public'/i,
        `Missing search_path on SECURITY DEFINER function:\n${header}`
      );
    }
  }
});

// 6. Check membership helpers enforce bm.status = 'active', b.is_active = true, and (SELECT auth.uid())
check('is_business_member & has_business_role enforce active membership, active business, and auth.uid()', () => {
  for (const fnName of ['is_business_member', 'has_business_role']) {
    const fnMatch = allSql.match(
      new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fnName}\\b[\\s\\S]*?\\$\\$;`, 'i')
    );
    assert.ok(fnMatch, `Missing ${fnName}`);
    assert.match(fnMatch[0], /bm\.status\s*=\s*'active'/i);
    assert.match(fnMatch[0], /b\.is_active\s*=\s*true/i);
    assert.match(fnMatch[0], /bm\.user_id\s*=\s*\(SELECT auth\.uid\(\)\)/i);
  }
});

// 7. Check numeric(12,3) overrides on inventory and invoice_items
check('numeric(12,3) used on inventory_balances, inventory_movements, and invoice_items', () => {
  const invBalBlock = allSql.match(/CREATE TABLE public\.inventory_balances\s*\([\s\S]*?\);/i)?.[0] || '';
  assert.match(invBalBlock, /\bquantity\s+numeric\(12,3\)\s+NOT NULL DEFAULT 0/i);
  assert.match(invBalBlock, /\blow_stock_threshold\s+numeric\(12,3\)\s+NOT NULL DEFAULT 0/i);

  const invMovBlock = allSql.match(/CREATE TABLE public\.inventory_movements\s*\([\s\S]*?\);/i)?.[0] || '';
  assert.match(invMovBlock, /\bquantity_delta\s+numeric\(12,3\)\s+NOT NULL/i);
  assert.match(invMovBlock, /\bquantity_before\s+numeric\(12,3\)\s+NOT NULL/i);
  assert.match(invMovBlock, /\bquantity_after\s+numeric\(12,3\)\s+NOT NULL/i);

  const invItemsBlock = allSql.match(/CREATE TABLE public\.invoice_items\s*\([\s\S]*?\);/i)?.[0] || '';
  assert.match(invItemsBlock, /\bquantity\s+numeric\(12,3\)\s+NOT NULL/i);
});

// 8. Check Sprint Architectural Decision role overrides & cancel_invoice payment block
check('Role overrides: owner-only business/membership/settings RPCs', () => {
  for (const fnName of ['update_business', 'update_business_settings', 'manage_business_membership']) {
    const fnMatch = allSql.match(
      new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fnName}\\b[\\s\\S]*?\\$\\$;`, 'i')
    );
    assert.ok(fnMatch, `Missing ${fnName}`);
    assert.match(fnMatch[0], /has_business_role\(p_business_id,\s*ARRAY\['owner'\]\)/i, `${fnName} must require owner only`);
  }
});

check('Role overrides: owner/admin RPCs and cancel_invoice payment block', () => {
  for (const fnName of ['list_business_members', 'archive_product', 'update_low_stock_threshold', 'cancel_invoice', 'set_default_invoice_theme']) {
    const fnMatch = allSql.match(
      new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fnName}\\b[\\s\\S]*?\\$\\$;`, 'i')
    );
    assert.ok(fnMatch, `Missing ${fnName}`);
    assert.match(fnMatch[0], /has_business_role\(p_business_id,\s*ARRAY\['owner',\s*'admin'\]\)/i, `${fnName} must require owner or admin`);
  }

  const cancelMatch = allSql.match(/CREATE OR REPLACE FUNCTION public\.cancel_invoice\b[\s\S]*?\$\$;/i);
  assert.ok(cancelMatch);
  assert.match(cancelMatch[0], /v_invoice\.amount_received\s*>\s*0/i);
  assert.match(cancelMatch[0], /Cannot cancel an invoice that already has recorded payments/i);
});

// 9. Check Postgres 17 column-list ON DELETE SET NULL syntax
check('Postgres 17 column-list ON DELETE SET NULL on nullable composite FKs', () => {
  assert.match(allSql, /ON DELETE SET NULL \(category_id\)/i);
  assert.match(allSql, /ON DELETE SET NULL \(theme_id\)/i);
  assert.match(allSql, /ON DELETE SET NULL \(customer_id\)/i);
});

// 10. Check all FOR UPDATE policies specify both USING and WITH CHECK
check('All FOR UPDATE policies specify both USING and WITH CHECK', () => {
  const policies = allSql.match(/CREATE POLICY[^;]*?;/gi) || [];
  const updatePolicies = policies.filter((p) => /\bFOR UPDATE\b/i.test(p));
  assert.equal(updatePolicies.length, 7, `Expected 7 UPDATE policies, got ${updatePolicies.length}`);
  for (const policy of updatePolicies) {
    assert.match(policy, /\bUSING\s*\(/i, `UPDATE policy missing USING:\n${policy}`);
    assert.match(policy, /\bWITH CHECK\s*\(/i, `UPDATE policy missing WITH CHECK:\n${policy}`);
  }
});

// 11. Check storage buckets & safe CASE WHEN UUID guard
check('Storage buckets private with 5MB limit, allowed MIME types, and CASE WHEN UUID guard', () => {
  const storageSql = sqlByFile['20261218000400_storage_buckets_and_policies.sql'];
  assert.match(storageSql, /'product-images'[\s\S]*?false,\s*5242880,\s*ARRAY\['image\/jpeg',\s*'image\/png',\s*'image\/webp'\]/i);
  assert.match(storageSql, /'invoice-assets'[\s\S]*?false,\s*5242880,\s*ARRAY\['image\/jpeg',\s*'image\/png',\s*'image\/webp'\]/i);

  const policyBlocks = storageSql.match(/CREATE POLICY[^;]*ON storage\.objects[^;]*;/gi) || [];
  assert.equal(policyBlocks.length, 7, 'Expected 7 storage.objects policies');
  for (const policy of policyBlocks) {
    assert.match(policy, /CASE\s+WHEN\s+name\s*~\s*'\^\[0-9a-fA-F\]\{8\}-\[0-9a-fA-F\]\{4\}-\[0-9a-fA-F\]\{4\}-\[0-9a-fA-F\]\{4\}-\[0-9a-fA-F\]\{12\}\/\[\^\/\]\+'/i);
    assert.match(policy, /name\s*!~\s*'\(\^\|\/\)\\\.\\\.\(\/\|\$\)'/i);
    assert.match(policy, /split_part\(name,\s*'\/',\s*1\)::uuid/i);
    assert.match(policy, /ELSE false\s+END/i);
  }
});

console.log(`\nAll ${checksPassed} SQL contract checks passed.`);
