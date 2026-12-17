import { connection } from 'next/server'
import { apiError } from '@/lib/api/v1'
import { SITE } from '@/lib/site'

// Anything else under /api/v1 answers in the same JSON error shape as the real endpoints.

async function notFound() {
  await connection()
  return apiError(404, 'not_found', `No such endpoint. The API is described at ${SITE}/docs.`)
}

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE }
