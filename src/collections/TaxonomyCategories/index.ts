import type { CollectionConfig } from 'payload'

import { adminOnly } from '@/access/adminOnly'
import { publicAccess } from '@/access/publicAccess'

/**
 * Taxonomy categories imported from Shopify's product taxonomy.
 * Denormalized for fast search autocomplete and tree traversal.
 * Used by products for category assignment and attribute values.
 */
export const TaxonomyCategories: CollectionConfig = {
  slug: 'taxonomy-categories',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'fullPath', 'level', 'verticalPrefix', 'productCount'],
    group: 'Taxonomy',
    description:
      'Shopify taxonomy categories with denormalized hierarchy and attributes. Import from taxonomy.json; edit only when fixing data.',
  },
  access: {
    read: publicAccess,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    {
      name: 'categoryId',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        description: 'Shopify taxonomy category ID, e.g. gid://shopify/TaxonomyCategory/ap-2',
      },
    },
    {
      name: 'name',
      type: 'text',
      required: true,
      admin: {
        description: 'Category display name, e.g. Pet Supplies',
      },
    },
    {
      name: 'fullPath',
      type: 'text',
      required: true,
      index: true,
      admin: {
        description: 'Full breadcrumb path, e.g. Animals & Pet Supplies > Pet Supplies',
      },
    },
    {
      name: 'level',
      type: 'number',
      required: true,
      index: true,
      admin: {
        description: 'Depth in hierarchy; 0 = root category',
      },
    },
    {
      name: 'verticalName',
      type: 'text',
      index: true,
      admin: {
        description: 'Name of the root vertical this category belongs to',
      },
    },
    {
      name: 'verticalPrefix',
      type: 'text',
      index: true,
      admin: {
        description: 'Vertical code used in categoryId, e.g. ap for Animals & Pet Supplies',
      },
    },
    {
      name: 'parentId',
      type: 'text',
      index: true,
      admin: {
        description: 'Parent category Shopify ID; null for root categories',
      },
    },
    {
      name: 'ancestorIds',
      type: 'array',
      fields: [
        {
          // NOTE: array rows already have an internal `id` field (integer).
          // Avoid naming collisions by using `categoryId` for the Shopify GID.
          name: 'categoryId',
          type: 'text',
          required: true,
        },
      ],
      admin: {
        description: 'All parent category IDs from root to immediate parent, for path queries',
      },
    },
    {
      name: 'ancestorNames',
      type: 'array',
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
        },
      ],
      admin: {
        description: 'Parent names in order, for breadcrumb display without joins',
      },
    },
    {
      name: 'hasChildren',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'True if this category has at least one child',
      },
    },
    {
      name: 'childrenIds',
      type: 'array',
      fields: [
        {
          // NOTE: array rows already have an internal `id` field (integer).
          // Avoid naming collisions by using `categoryId` for the Shopify GID.
          name: 'categoryId',
          type: 'text',
          required: true,
        },
      ],
      admin: {
        description: 'Direct child category IDs for tree traversal',
      },
    },
    {
      name: 'childrenNames',
      type: 'array',
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
        },
      ],
      admin: {
        description: 'Direct child names for UI labels',
      },
    },
    {
      name: 'descendantCount',
      type: 'number',
      defaultValue: 0,
      admin: {
        description: 'Total number of descendants at all levels',
      },
    },
    {
      name: 'isLeaf',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'True if this category has no children (leaf node)',
      },
    },
    {
      name: 'attributesData',
      type: 'json',
      admin: {
        description:
          'Denormalized attribute definitions with possible values; structure: [{ id, name, handle, description, extended?, values?: [{ id, name, handle }] }]',
      },
    },
    {
      name: 'searchText',
      type: 'text',
      index: true,
      admin: {
        description: 'Concatenated searchable text for full-text search (name, path, vertical)',
      },
    },
    {
      name: 'pathTokens',
      type: 'array',
      fields: [
        {
          name: 'token',
          type: 'text',
          required: true,
        },
      ],
      admin: {
        description: 'Tokenized path components for filtering and faceted search',
      },
    },
  ],
}

