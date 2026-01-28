import type { Payload, PayloadRequest } from 'payload'
import path from 'path'
import { readFile } from 'node:fs/promises'

/** Shopify taxonomy.json types */
interface TaxonomyAttributeValue {
  id: string
  name: string
  handle: string
}

interface TaxonomyAttribute {
  id: string
  name: string
  handle: string
  description: string
  extended?: boolean
  extended_attributes?: unknown[]
  values?: TaxonomyAttributeValue[]
}

interface ShopifyCategory {
  id: string
  level: number
  name: string
  full_name: string
  parent_id: string | null
  attributes: TaxonomyAttribute[]
  return_reasons?: unknown[]
  children: { id: string; name: string }[]
  ancestors: { id: string; name: string }[]
}

interface ShopifyVertical {
  name: string
  prefix: string
  categories: ShopifyCategory[]
}

interface TaxonomyJson {
  version?: string
  verticals: ShopifyVertical[]
}

/** Flatten all categories from all verticals with vertical context */
function flattenCategories(json: TaxonomyJson): Array<ShopifyCategory & { verticalName: string; verticalPrefix: string }> {
  const out: Array<ShopifyCategory & { verticalName: string; verticalPrefix: string }> = []
  for (const v of json.verticals) {
    for (const c of v.categories) {
      out.push({
        ...c,
        verticalName: v.name,
        verticalPrefix: v.prefix,
      })
    }
  }
  return out
}

/** Compute descendantCount for each category id (mutates map) */
function computeDescendantCounts(
  flat: Array<{ id: string; level: number; children: { id: string }[] }>,
): Map<string, number> {
  const countById = new Map<string, number>()

  const maxLevel = Math.max(...flat.map((c) => c.level), 0)
  for (let level = maxLevel; level >= 0; level--) {
    for (const c of flat.filter((x) => x.level === level)) {
      const childCounts = (c.children || []).map((ch) => countById.get(ch.id) ?? 0)
      const sum = (c.children || []).length + childCounts.reduce((a, b) => a + b, 0)
      countById.set(c.id, sum)
    }
  }
  return countById
}

/** Build Payload taxonomy-categories document from Shopify category */
function toPayloadDocument(
  c: ShopifyCategory & { verticalName: string; verticalPrefix: string },
  descendantCount: number,
): Record<string, unknown> {
  const fullPath = c.full_name ?? c.name
  const pathTokens = fullPath.split(/\s*>\s*/).filter(Boolean)
  const searchText = [c.name, fullPath, c.verticalName].filter(Boolean).join(' ')

  return {
    categoryId: c.id,
    name: c.name,
    fullPath,
    level: c.level,
    verticalName: c.verticalName ?? undefined,
    verticalPrefix: c.verticalPrefix ?? undefined,
    parentId: c.parent_id ?? undefined,
    ancestorIds: (c.ancestors ?? []).map((a) => ({ categoryId: a.id })),
    ancestorNames: (c.ancestors ?? []).map((a) => ({ name: a.name })),
    hasChildren: (c.children?.length ?? 0) > 0,
    childrenIds: (c.children ?? []).map((ch) => ({ categoryId: ch.id })),
    childrenNames: (c.children ?? []).map((ch) => ({ name: ch.name })),
    descendantCount,
    isLeaf: (c.children?.length ?? 0) === 0,
    attributesData: c.attributes?.length ? c.attributes : undefined,
    searchText: searchText || undefined,
    pathTokens: pathTokens.map((t) => ({ token: t })),
    productCount: 0,
  }
}

const DEFAULT_TAXONOMY_PATH = path.resolve(process.cwd(), 'src', 'taxonomy.json')
const BATCH_SIZE = 100

export type IngestTaxonomyOptions = {
  /** Path to taxonomy.json. Defaults to src/taxonomy.json relative to cwd. */
  filePath?: string
  /** Clear existing taxonomy-categories before importing. Default true. */
  clearFirst?: boolean
  /** Bypass access control. Default true (recommended for one-off scripts). */
  overrideAccess?: boolean
  /** Log progress every N categories. 0 = no progress logs. Default 500. */
  logEvery?: number
}

/**
 * Ingest Shopify taxonomy.json into the taxonomy-categories collection.
 * Call with getPayload() and createLocalReq() from a seed route or script.
 */
export async function ingestTaxonomyFromFile(
  payload: Payload,
  req: PayloadRequest,
  options: IngestTaxonomyOptions = {},
): Promise<{ created: number; errors: number }> {
  const {
    filePath = DEFAULT_TAXONOMY_PATH,
    clearFirst = true,
    overrideAccess = true,
    logEvery = 500,
  } = options

  const raw = await readFile(filePath, 'utf-8')
  const json = JSON.parse(raw) as TaxonomyJson
  if (!json.verticals?.length) {
    payload.logger.warn('ingestTaxonomy: no verticals in file')
    return { created: 0, errors: 0 }
  }

  const flat = flattenCategories(json)
  const descendantCounts = computeDescendantCounts(flat)

  if (clearFirst) {
    await payload.db.deleteMany({
      collection: 'taxonomy-categories',
      req,
      where: {},
    })
    payload.logger.info(`ingestTaxonomy: cleared taxonomy-categories`)
  }

  let created = 0
  let errors = 0
  for (let i = 0; i < flat.length; i += BATCH_SIZE) {
    const batch = flat.slice(i, i + BATCH_SIZE)
    const results = await Promise.allSettled(
      batch.map((c) => {
        const doc = toPayloadDocument(c, descendantCounts.get(c.id) ?? 0)
        return payload.create({
          collection: 'taxonomy-categories',
          data: doc as any,
          overrideAccess,
          req,
        })
      }),
    )
    for (const r of results) {
      if (r.status === 'fulfilled') created++
      else {
        errors++
        payload.logger.error({ err: r.reason, message: 'ingestTaxonomy create failed' })
      }
    }
    if (logEvery > 0 && (i + batch.length) % logEvery === 0) {
      payload.logger.info(`ingestTaxonomy: ${i + batch.length}/${flat.length} categories`)
    }
  }

  payload.logger.info(`ingestTaxonomy: done. created=${created} errors=${errors}`)
  return { created, errors }
}


