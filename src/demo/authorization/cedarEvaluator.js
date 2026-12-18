/**
 * Cedar WASM authorization engine wrapper for TallyShelf.
 *
 * Initializes @cedar-policy/cedar-wasm, validates schemas, policies, and entities,
 * and evaluates authorization requests using Cedar's real isAuthorized() engine.
 */

import { CEDAR_POLICY_SET } from './cedarPolicies.js';
import { CEDAR_SCHEMA } from './cedarSchema.js';
import { createCedarSeedEntities } from './cedarSeedEntities.js';

let cedarPromise = null;

function isNodeEnvironment() {
  return (
    typeof process !== 'undefined' &&
    typeof process.versions?.node === 'string' &&
    typeof window === 'undefined'
  );
}

async function loadCedarWasm() {
  if (isNodeEnvironment()) {
    const nodejsEntry = '@cedar-policy/cedar-wasm/nodejs';
    return import(/* @vite-ignore */ nodejsEntry);
  }
  const [cedarWeb, wasmModule] = await Promise.all([
    import('@cedar-policy/cedar-wasm/web'),
    import('@cedar-policy/cedar-wasm/web/cedar_wasm_bg.wasm?url'),
  ]);
  await cedarWeb.default(wasmModule.default);
  return cedarWeb;
}

/**
 * Initialize and cache the Cedar WASM module.
 */
export async function initCedar() {
  if (!cedarPromise) {
    cedarPromise = loadCedarWasm().catch((err) => {
      cedarPromise = null;
      throw err;
    });
  }
  return cedarPromise;
}

/**
 * Normalize an EntityUid from either `{ type, id }` or `'Type::"id"'` format.
 */
export function normalizeEntityUid(value, fieldName = 'entity') {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const { type, id } = value;
    if (typeof type === 'string' && type.trim() && typeof id === 'string' && id.trim()) {
      return { type: type.trim(), id: id.trim() };
    }
    throw new Error(`Invalid ${fieldName} UID object: expected non-empty "type" and "id" strings.`);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*(?:::[A-Za-z_][A-Za-z0-9_]*)*)::"([^"]+)"$/);
    if (match) {
      return { type: match[1], id: match[2] };
    }
    throw new Error(
      `Invalid ${fieldName} UID string "${value}": expected format Namespace::Type::"id".`
    );
  }

  throw new Error(`Missing or invalid ${fieldName} UID.`);
}

function formatError(err) {
  if (!err) return { message: 'Unknown Cedar error' };
  if (typeof err === 'string') return { message: err };
  return {
    message: err.message || String(err),
    ...(err.help ? { help: err.help } : {}),
    ...(err.severity ? { severity: err.severity } : {}),
    ...(err.errorCode ? { errorCode: err.errorCode } : {}),
  };
}

/**
 * Validate schema parsing, policy parsing, entity parsing, and policy-against-schema validation.
 */
export async function validateCedarConfiguration({
  schema = CEDAR_SCHEMA,
  policies = CEDAR_POLICY_SET,
  entities = createCedarSeedEntities(),
} = {}) {
  const cedar = await initCedar();

  const schemaResult = cedar.checkParseSchema(schema);
  const policyParseResult = cedar.checkParsePolicySet(policies);
  const entitiesParseResult =
    schemaResult.type === 'success'
      ? cedar.checkParseEntities({ entities, schema })
      : { type: 'failure', errors: [{ message: 'Skipped entity check because schema failed to parse.' }] };

  const validationResult =
    schemaResult.type === 'success' && policyParseResult.type === 'success'
      ? cedar.validate({
          schema,
          policies,
          validationSettings: { mode: 'strict' },
        })
      : {
          type: 'failure',
          errors: [{ message: 'Skipped policy validation due to schema or policy parse errors.' }],
          warnings: [],
        };

  const errors = [];
  const warnings = [];

  if (schemaResult.type === 'failure') {
    errors.push(...schemaResult.errors.map((e) => ({ stage: 'schema', ...formatError(e) })));
  }
  if (policyParseResult.type === 'failure') {
    errors.push(...policyParseResult.errors.map((e) => ({ stage: 'policyParse', ...formatError(e) })));
  }
  if (entitiesParseResult.type === 'failure') {
    errors.push(...entitiesParseResult.errors.map((e) => ({ stage: 'entitiesParse', ...formatError(e) })));
  }
  if (validationResult.type === 'failure') {
    errors.push(...validationResult.errors.map((e) => ({ stage: 'validate', ...formatError(e) })));
    warnings.push(...(validationResult.warnings || []).map((w) => ({ stage: 'validate', ...formatError(w) })));
  } else if (validationResult.type === 'success') {
    for (const ve of validationResult.validationErrors || []) {
      errors.push({ stage: 'validate', policyId: ve.policyId, ...formatError(ve.error) });
    }
    for (const vw of validationResult.validationWarnings || []) {
      warnings.push({ stage: 'validate', policyId: vw.policyId, ...formatError(vw.error) });
    }
    for (const ow of validationResult.otherWarnings || []) {
      warnings.push({ stage: 'validate', ...formatError(ow) });
    }
  }

  return {
    valid: errors.length === 0,
    cedarVersion: cedar.getCedarVersion(),
    schemaResult,
    policyParseResult,
    entitiesParseResult,
    validationResult,
    errors,
    warnings,
  };
}

/**
 * Evaluate a single authorization request through the Cedar WASM engine.
 */
export async function evaluateAuthorization({
  principal,
  action,
  resource,
  context = {},
  schema = CEDAR_SCHEMA,
  policies = CEDAR_POLICY_SET,
  entities = createCedarSeedEntities(),
  validateRequest = true,
} = {}) {
  const cedar = await initCedar();
  const cedarVersion = cedar.getCedarVersion();

  let normalizedPrincipal;
  let normalizedAction;
  let normalizedResource;

  try {
    normalizedPrincipal = normalizeEntityUid(principal, 'principal');
    normalizedAction = normalizeEntityUid(action, 'action');
    normalizedResource = normalizeEntityUid(resource, 'resource');
  } catch (err) {
    return {
      decision: 'DENY',
      rawDecision: null,
      allowed: false,
      ok: false,
      reason: [],
      errors: [{ stage: 'requestInput', message: err.message }],
      warnings: [],
      cedarVersion,
      request: { principal, action, resource, context },
    };
  }

  if (context === null || typeof context !== 'object' || Array.isArray(context)) {
    return {
      decision: 'DENY',
      rawDecision: null,
      allowed: false,
      ok: false,
      reason: [],
      errors: [{ stage: 'requestInput', message: 'Invalid context: expected a plain object.' }],
      warnings: [],
      cedarVersion,
      request: {
        principal: normalizedPrincipal,
        action: normalizedAction,
        resource: normalizedResource,
        context,
      },
    };
  }

  const answer = cedar.isAuthorized({
    principal: normalizedPrincipal,
    action: normalizedAction,
    resource: normalizedResource,
    context,
    schema,
    validateRequest,
    policies,
    entities,
  });

  if (answer.type === 'failure') {
    return {
      decision: 'DENY',
      rawDecision: null,
      allowed: false,
      ok: false,
      reason: [],
      errors: (answer.errors || []).map((e) => ({ stage: 'authorization', ...formatError(e) })),
      warnings: (answer.warnings || []).map((w) => ({ stage: 'authorization', ...formatError(w) })),
      cedarVersion,
      request: {
        principal: normalizedPrincipal,
        action: normalizedAction,
        resource: normalizedResource,
        context,
      },
    };
  }

  const rawDecision = answer.response.decision;
  const allowed = rawDecision === 'allow';
  const diagnostics = answer.response.diagnostics || { reason: [], errors: [] };

  return {
    decision: allowed ? 'ALLOW' : 'DENY',
    rawDecision,
    allowed,
    ok: true,
    reason: diagnostics.reason || [],
    errors: (diagnostics.errors || []).map((e) => ({ stage: 'evaluation', ...formatError(e) })),
    warnings: (answer.warnings || []).map((w) => ({ stage: 'authorization', ...formatError(w) })),
    cedarVersion,
    request: {
      principal: normalizedPrincipal,
      action: normalizedAction,
      resource: normalizedResource,
      context,
    },
  };
}

/**
 * Create a reusable authorizer bound to a schema, policy set, and entity store.
 */
export async function createCedarAuthorizer({
  schema = CEDAR_SCHEMA,
  policies = CEDAR_POLICY_SET,
  entities = createCedarSeedEntities(),
} = {}) {
  const validation = await validateCedarConfiguration({ schema, policies, entities });

  return {
    validation,
    validate: () => validateCedarConfiguration({ schema, policies, entities }),
    authorize: (request) =>
      evaluateAuthorization({
        ...request,
        schema,
        policies,
        entities,
      }),
  };
}
