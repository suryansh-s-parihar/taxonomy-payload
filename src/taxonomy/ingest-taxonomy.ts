import { getPayload } from 'payload'
import config from '@payload-config'
import { ingestTaxonomyFromFile } from './ingestTaxonomy'

type Args = {
  filePath?: string
  clearFirst?: boolean
  logEvery?: number
}

function parseArgs(argv: string[]): Args {
  const args: Args = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--file' || a === '--filePath') args.filePath = argv[++i]
    else if (a === '--clear') args.clearFirst = true
    else if (a === '--no-clear') args.clearFirst = false
    else if (a === '--logEvery') args.logEvery = Number(argv[++i])
  }
  return args
}

const { filePath, clearFirst, logEvery } = parseArgs(process.argv.slice(2))

const payload = await getPayload({ config })

// `ingestTaxonomyFromFile` uses `payload.db.deleteMany`, which expects a PayloadRequest.
// For one-off scripts, we can pass a minimal req object and override access.
const req = {
  payload,
  user: undefined,
} as any

const result = await ingestTaxonomyFromFile(payload, req, {
  filePath,
  clearFirst,
  overrideAccess: true,
  logEvery,
})

payload.logger.info(result)

