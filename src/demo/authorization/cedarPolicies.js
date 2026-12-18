/**
 * Cedar authorization policies for TallyShelf.
 *
 * Grants access only when the principal's business matches the resource's
 * active business. Cross-business access is denied by Cedar's default-deny
 * evaluation semantics.
 */

import { CEDAR_ACTIONS, CEDAR_NAMESPACE } from './cedarSchema.js';

export const CEDAR_STATIC_POLICIES = {
  'allow-own-business-view-invoice': [
    `@id("allow-own-business-view-invoice")`,
    `permit(`,
    `  principal is ${CEDAR_NAMESPACE}::User,`,
    `  action == ${CEDAR_ACTIONS.VIEW_INVOICE},`,
    `  resource is ${CEDAR_NAMESPACE}::Invoice`,
    `)`,
    `when {`,
    `  principal.business == resource.business &&`,
    `  resource.business.isActive`,
    `};`,
  ].join('\n'),

  'allow-own-business-adjust-stock': [
    `@id("allow-own-business-adjust-stock")`,
    `permit(`,
    `  principal is ${CEDAR_NAMESPACE}::User,`,
    `  action == ${CEDAR_ACTIONS.ADJUST_STOCK},`,
    `  resource is ${CEDAR_NAMESPACE}::InventoryItem`,
    `)`,
    `when {`,
    `  principal.business == resource.business &&`,
    `  resource.business.isActive`,
    `};`,
  ].join('\n'),
};

export const CEDAR_POLICY_SET = {
  staticPolicies: CEDAR_STATIC_POLICIES,
};

export const CEDAR_POLICY_TEXT = Object.values(CEDAR_STATIC_POLICIES).join('\n\n');
