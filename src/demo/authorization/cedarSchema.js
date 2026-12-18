/**
 * Cedar schema definition for the TallyShelf multi-tenant authorization engine.
 *
 * Defines Business, User, Invoice, and InventoryItem entities along with the
 * viewInvoice and adjustStock actions under the TallyShelf namespace.
 */

export const CEDAR_NAMESPACE = 'TallyShelf';

export const CEDAR_ACTIONS = Object.freeze({
  VIEW_INVOICE: `${CEDAR_NAMESPACE}::Action::"viewInvoice"`,
  ADJUST_STOCK: `${CEDAR_NAMESPACE}::Action::"adjustStock"`,
});

export const CEDAR_SCHEMA = {
  [CEDAR_NAMESPACE]: {
    entityTypes: {
      Business: {
        shape: {
          type: 'Record',
          attributes: {
            name: { type: 'String' },
            slug: { type: 'String' },
            isActive: { type: 'Boolean' },
          },
        },
      },
      User: {
        memberOfTypes: ['Business'],
        shape: {
          type: 'Record',
          attributes: {
            name: { type: 'String' },
            email: { type: 'String' },
            role: { type: 'String' },
            business: { type: 'Entity', name: 'Business' },
          },
        },
      },
      Invoice: {
        memberOfTypes: ['Business'],
        shape: {
          type: 'Record',
          attributes: {
            invoiceNumber: { type: 'String' },
            status: { type: 'String' },
            total: { type: 'Long' },
            business: { type: 'Entity', name: 'Business' },
          },
        },
      },
      InventoryItem: {
        memberOfTypes: ['Business'],
        shape: {
          type: 'Record',
          attributes: {
            sku: { type: 'String' },
            name: { type: 'String' },
            quantity: { type: 'Long' },
            business: { type: 'Entity', name: 'Business' },
          },
        },
      },
    },
    actions: {
      viewInvoice: {
        appliesTo: {
          principalTypes: ['User'],
          resourceTypes: ['Invoice'],
          context: {
            type: 'Record',
            attributes: {},
          },
        },
      },
      adjustStock: {
        appliesTo: {
          principalTypes: ['User'],
          resourceTypes: ['InventoryItem'],
          context: {
            type: 'Record',
            attributes: {},
          },
        },
      },
    },
  },
};
