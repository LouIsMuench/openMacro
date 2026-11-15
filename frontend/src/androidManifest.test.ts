import { describe, expect, it } from 'vitest'

/**
 * Android Auto Backup must not upload app data (WebView IndexedDB with the health log, sync token) to the
 * cloud. Android 12+ reads dataExtractionRules, Android 8-11 read fullBackupContent.
 */
const files = import.meta.glob('../android/app/src/main/{AndroidManifest.xml,res/xml/*.xml}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const read = (suffix: string) => Object.entries(files).find(([path]) => path.endsWith(suffix))?.[1] ?? ''
const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external']
const excludesAll = (xml: string) => DOMAINS.every((d) => new RegExp(`<exclude\\s+domain="${d}"\\s+path="\\."\\s*/>`).test(xml))

describe('Android backup rules', () => {
  it('manifest points to both rule files', () => {
    const manifest = read('AndroidManifest.xml')
    expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"')
    expect(manifest).toContain('android:fullBackupContent="@xml/backup_rules"')
  })

  it('Android 12+: cloud backup excludes every domain, device transfer excludes nothing', () => {
    const xml = read('res/xml/data_extraction_rules.xml')
    const cloud = xml.match(/<cloud-backup>([\s\S]*?)<\/cloud-backup>/)?.[1] ?? ''
    expect(excludesAll(cloud)).toBe(true)
    const transfer = xml.match(/<device-transfer\s*\/>|<device-transfer>([\s\S]*?)<\/device-transfer>/)
    expect(transfer).not.toBeNull()
    expect(transfer?.[1] ?? '').not.toContain('<exclude')
  })

  it('Android 8-11: full backup content excludes every domain', () => {
    const xml = read('res/xml/backup_rules.xml')
    expect(xml).toContain('<full-backup-content>')
    expect(excludesAll(xml)).toBe(true)
  })
})
