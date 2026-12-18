/**
 * Isolated simulated Cedar entities for multi-tenant authorization verification.
 *
 * Contains fictional data for Greenfield Supplies (Business A) and
 * Horizon Traders (Business B), their users, sample invoices, and sample inventory.
 */

import { CEDAR_NAMESPACE } from './cedarSchema.js';

export const ENTITY_UIDS = Object.freeze({
  BUSINESS_A: { type: `${CEDAR_NAMESPACE}::Business`, id: 'business-a' },
  BUSINESS_B: { type: `${CEDAR_NAMESPACE}::Business`, id: 'business-b' },
  USER_A: { type: `${CEDAR_NAMESPACE}::User`, id: 'user-a' },
  USER_B: { type: `${CEDAR_NAMESPACE}::User`, id: 'user-b' },
  INVOICE_A_1: { type: `${CEDAR_NAMESPACE}::Invoice`, id: 'inv-a-101' },
  INVOICE_B_1: { type: `${CEDAR_NAMESPACE}::Invoice`, id: 'inv-b-201' },
  ITEM_A_1: { type: `${CEDAR_NAMESPACE}::InventoryItem`, id: 'item-a-001' },
  ITEM_B_1: { type: `${CEDAR_NAMESPACE}::InventoryItem`, id: 'item-b-001' },
});

function entityRef(uid) {
  return { __entity: uid };
}

export function createCedarSeedEntities() {
  return [
    {
      uid: ENTITY_UIDS.BUSINESS_A,
      attrs: {
        name: 'Greenfield Supplies',
        slug: 'greenfield-supplies',
        isActive: true,
      },
      parents: [],
    },
    {
      uid: ENTITY_UIDS.BUSINESS_B,
      attrs: {
        name: 'Horizon Traders',
        slug: 'horizon-traders',
        isActive: true,
      },
      parents: [],
    },
    {
      uid: ENTITY_UIDS.USER_A,
      attrs: {
        name: 'User A (Greenfield)',
        email: 'user-a@greenfield-demo.invalid',
        role: 'owner',
        business: entityRef(ENTITY_UIDS.BUSINESS_A),
      },
      parents: [ENTITY_UIDS.BUSINESS_A],
    },
    {
      uid: ENTITY_UIDS.USER_B,
      attrs: {
        name: 'User B (Horizon)',
        email: 'user-b@horizon-demo.invalid',
        role: 'owner',
        business: entityRef(ENTITY_UIDS.BUSINESS_B),
      },
      parents: [ENTITY_UIDS.BUSINESS_B],
    },
    {
      uid: ENTITY_UIDS.INVOICE_A_1,
      attrs: {
        invoiceNumber: 'GS-INV-101',
        status: 'issued',
        total: 14500,
        business: entityRef(ENTITY_UIDS.BUSINESS_A),
      },
      parents: [ENTITY_UIDS.BUSINESS_A],
    },
    {
      uid: ENTITY_UIDS.INVOICE_B_1,
      attrs: {
        invoiceNumber: 'HT-INV-201',
        status: 'issued',
        total: 28900,
        business: entityRef(ENTITY_UIDS.BUSINESS_B),
      },
      parents: [ENTITY_UIDS.BUSINESS_B],
    },
    {
      uid: ENTITY_UIDS.ITEM_A_1,
      attrs: {
        sku: 'GS-001',
        name: 'Screws',
        quantity: 48,
        business: entityRef(ENTITY_UIDS.BUSINESS_A),
      },
      parents: [ENTITY_UIDS.BUSINESS_A],
    },
    {
      uid: ENTITY_UIDS.ITEM_B_1,
      attrs: {
        sku: 'HT-001',
        name: 'Steel Bolts',
        quantity: 120,
        business: entityRef(ENTITY_UIDS.BUSINESS_B),
      },
      parents: [ENTITY_UIDS.BUSINESS_B],
    },
  ];
}
