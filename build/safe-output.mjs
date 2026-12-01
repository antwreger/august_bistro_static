import { resolve, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

const docs = fileURLToPath(new URL('../docs/', import.meta.url))
const contains = (parent, child) => {
  const path = relative(resolve(parent), resolve(child))
  return path === '' || (!path.startsWith('..') && !isAbsolute(path))
}

export function assertSafeBuildOutput(directory) {
  if (contains(directory, docs) || contains(docs, directory)) {
    throw new Error('Build output must be separate from docs/ and its parent directories.')
  }
}
