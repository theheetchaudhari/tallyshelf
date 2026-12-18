import test from 'node:test';
import assert from 'node:assert/strict';
import { CEDAR_ACTIONS, CEDAR_NAMESPACE, CEDAR_SCHEMA } from '../src/demo/authorization/cedarSchema.js';
import { CEDAR_POLICY_SET, CEDAR_POLICY_TEXT } from '../src/demo/authorization/cedarPolicies.js';
import { createCedarSeedEntities, ENTITY_UIDS } from '../src/demo/authorization/cedarSeedEntities.js';
import {
  createCedarAuthorizer,
  evaluateAuthorization,
  initCedar,
  validateCedarConfiguration,
} from '../src/demo/authorization/cedarEvaluator.js';

test('Cedar WASM engine initializes and validates schema, policies, and seed entities', async () => {
  const cedar = await initCedar();
  assert.ok(cedar.getCedarVersion(), 'Expected Cedar version string');

  const validation = await validateCedarConfiguration();
  assert.equal(validation.valid, true, `Expected valid Cedar config, got errors: ${JSON.stringify(validation.errors)}`);
  assert.equal(validation.schemaResult.type, 'success');
  assert.equal(validation.policyParseResult.type, 'success');
  assert.equal(validation.entitiesParseResult.type, 'success');
  assert.equal(validation.validationResult.type, 'success');
  assert.equal(validation.errors.length, 0);

  // Also verify combined policy text parses cleanly
  const textParse = cedar.checkParsePolicySet({ staticPolicies: CEDAR_POLICY_TEXT });
  assert.equal(textParse.type, 'success');
});

test('Required Cedar authorization scenarios evaluate with expected ALLOW and DENY decisions', async () => {
  const authorizer = await createCedarAuthorizer();
  assert.equal(authorizer.validation.valid, true);

  // 1. User A views Business A invoice -> ALLOW
  const scenario1 = await authorizer.authorize({
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_A_1,
  });
  assert.equal(scenario1.ok, true);
  assert.equal(scenario1.decision, 'ALLOW');
  assert.equal(scenario1.allowed, true);
  assert.deepEqual(scenario1.reason, ['allow-own-business-view-invoice']);

  // 2. User A views Business B invoice -> DENY
  const scenario2 = await authorizer.authorize({
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_B_1,
  });
  assert.equal(scenario2.ok, true);
  assert.equal(scenario2.decision, 'DENY');
  assert.equal(scenario2.allowed, false);
  assert.deepEqual(scenario2.reason, []);

  // 3. User B views Business B invoice -> ALLOW
  const scenario3 = await authorizer.authorize({
    principal: ENTITY_UIDS.USER_B,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_B_1,
  });
  assert.equal(scenario3.ok, true);
  assert.equal(scenario3.decision, 'ALLOW');
  assert.equal(scenario3.allowed, true);
  assert.deepEqual(scenario3.reason, ['allow-own-business-view-invoice']);

  // 4. User A adjusts Business B stock -> DENY
  const scenario4 = await authorizer.authorize({
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.ADJUST_STOCK,
    resource: ENTITY_UIDS.ITEM_B_1,
  });
  assert.equal(scenario4.ok, true);
  assert.equal(scenario4.decision, 'DENY');
  assert.equal(scenario4.allowed, false);
  assert.deepEqual(scenario4.reason, []);
});

test('Own-business stock adjustment is allowed while inactive business is denied', async () => {
  const ownStock = await evaluateAuthorization({
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.ADJUST_STOCK,
    resource: ENTITY_UIDS.ITEM_A_1,
  });
  assert.equal(ownStock.ok, true);
  assert.equal(ownStock.decision, 'ALLOW');
  assert.deepEqual(ownStock.reason, ['allow-own-business-adjust-stock']);

  const inactiveEntities = createCedarSeedEntities().map((entity) =>
    entity.uid.type === ENTITY_UIDS.BUSINESS_A.type && entity.uid.id === ENTITY_UIDS.BUSINESS_A.id
      ? { ...entity, attrs: { ...entity.attrs, isActive: false } }
      : entity
  );

  const inactiveResult = await evaluateAuthorization({
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_A_1,
    entities: inactiveEntities,
  });
  assert.equal(inactiveResult.ok, true);
  assert.equal(inactiveResult.decision, 'DENY');
  assert.deepEqual(inactiveResult.reason, []);
});

test('Schema validation, policy parsing, and invalid authorization requests return structured errors', async () => {
  // Invalid schema
  const badSchemaResult = await validateCedarConfiguration({
    schema: {
      [CEDAR_NAMESPACE]: {
        entityTypes: { Broken: { shape: { type: 'NotARealCedarType' } } },
        actions: {},
      },
    },
  });
  assert.equal(badSchemaResult.valid, false);
  assert.equal(badSchemaResult.schemaResult.type, 'failure');
  assert.ok(badSchemaResult.errors.some((e) => e.stage === 'schema'));

  // Invalid policy syntax
  const badPolicyParse = await validateCedarConfiguration({
    schema: CEDAR_SCHEMA,
    policies: { staticPolicies: { broken: 'permit(principal, action, resource' } },
  });
  assert.equal(badPolicyParse.valid, false);
  assert.equal(badPolicyParse.policyParseResult.type, 'failure');
  assert.ok(badPolicyParse.errors.some((e) => e.stage === 'policyParse'));

  // Syntactically valid policy that violates the schema
  const invalidAgainstSchema = await validateCedarConfiguration({
    schema: CEDAR_SCHEMA,
    policies: {
      staticPolicies: {
        badAttr: `permit(principal is ${CEDAR_NAMESPACE}::User, action == ${CEDAR_ACTIONS.VIEW_INVOICE}, resource is ${CEDAR_NAMESPACE}::Invoice) when { principal.nonExistentAttr == "x" };`,
      },
    },
  });
  assert.equal(invalidAgainstSchema.valid, false);
  assert.ok(invalidAgainstSchema.errors.some((e) => e.stage === 'validate'));

  // Missing / malformed request inputs fail closed with DENY
  const missingPrincipal = await evaluateAuthorization({
    principal: null,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_A_1,
  });
  assert.equal(missingPrincipal.ok, false);
  assert.equal(missingPrincipal.decision, 'DENY');
  assert.ok(missingPrincipal.errors.some((e) => e.stage === 'requestInput'));

  // Invalid context type
  const badContext = await evaluateAuthorization({
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_A_1,
    context: 'not-an-object',
  });
  assert.equal(badContext.ok, false);
  assert.equal(badContext.decision, 'DENY');
  assert.ok(badContext.errors.some((e) => e.stage === 'requestInput'));

  // Request violates schema (viewInvoice applied to InventoryItem)
  const mismatchedActionResource = await evaluateAuthorization({
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.ITEM_A_1,
    policies: CEDAR_POLICY_SET,
  });
  assert.equal(mismatchedActionResource.ok, false);
  assert.equal(mismatchedActionResource.decision, 'DENY');
  assert.ok(mismatchedActionResource.errors.some((e) => e.stage === 'authorization'));
});
