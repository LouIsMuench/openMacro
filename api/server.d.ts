import type { Server } from 'node:http'

export function atomicWrite(file: string, data: string | Uint8Array): Promise<void>

export function createServer(options?: {
  dataDir?: string
  syncToken?: string
  allowNoToken?: boolean
  corsOrigin?: string
  maxBodyBytes?: number
  /** Optional AI route: the provider key (empty = route answers 503), its address and a fixed model. */
  aiApiKey?: string
  aiBaseUrl?: string
  aiModel?: string
  aiTimeoutMs?: number
}): Server
