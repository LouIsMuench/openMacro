import type { Server } from 'node:http'

export function atomicWrite(file: string, data: string | Uint8Array): Promise<void>

export function createServer(options?: {
  dataDir?: string
  syncToken?: string
  allowNoToken?: boolean
  corsOrigin?: string
  maxBodyBytes?: number
}): Server
