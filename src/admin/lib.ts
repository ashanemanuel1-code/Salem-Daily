import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { mediaUrl, type SBCfg } from '../App'

export const B = import.meta.env.BASE_URL
export let cfg: SBCfg | null = null
export let sb: SupabaseClient | null = null
let files: Record<string, number> = {}

export async function init(): Promise<boolean> {
  try { cfg = await (await fetch(B + 'data/supabase.json', { cache: 'no-store' })).json() } catch { cfg = null }
  if (!cfg?.url || !cfg?.anonKey) return false
  sb = createClient(cfg.url, cfg.anonKey)
  return true
}

export async function loadFiles() {
  try { const r = await fetch(mediaUrl(cfg!, 'data/_files.json') + '?t=' + Date.now(), { cache: 'no-store' }); files = r.ok ? await r.json() : {} } catch { files = {} }
}

/** Reads a data file: the published copy in Supabase if there is one, otherwise the copy shipped with the app. */
export async function loadData<T>(p: string, fallback: T): Promise<T> {
  if (files[p]) { try { const r = await fetch(mediaUrl(cfg!, 'data/' + p) + '?v=' + files[p], { cache: 'no-store' }); if (r.ok) return await r.json() } catch { /* fall back */ } }
  try { const r = await fetch(B + 'data/' + p, { cache: 'no-cache' }); if (r.ok) return await r.json() } catch { /* none */ }
  return fallback
}

async function put(path: string, body: Blob, contentType: string, cacheControl = '60') {
  const { error } = await sb!.storage.from('media').upload(path, body, { upsert: true, contentType, cacheControl })
  if (error) throw new Error(error.message.includes('row-level security') ? 'This account is not allowed to publish. Check the admins list in Supabase.' : error.message)
}

/** Publishes a data file; readers see it the next time they open the app. */
export async function saveData(p: string, data: unknown) {
  await put('data/' + p, new Blob([JSON.stringify(data)], { type: 'application/json' }), 'application/json', p.startsWith('bibles/') && p !== 'bibles/index.json' ? '3600' : '60')
  files = { ...files, [p]: Date.now() }
  await put('data/_files.json', new Blob([JSON.stringify(files)], { type: 'application/json' }), 'application/json', '0')
}

/** Uploads a picture or PDF and returns its public web address. */
export async function uploadMedia(folder: string, name: string, body: Blob, contentType: string) {
  const path = `${folder}/${name}`
  await put(path, body, contentType, '31536000')
  return mediaUrl(cfg!, path)
}

export async function removeMedia(url?: string) {
  const path = url?.split('/object/public/media/')[1]; if (!path || !sb) return
  try { await sb.storage.from('media').remove([decodeURIComponent(path.split('?')[0])]) } catch { /* ignore */ }
}

export const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'item'
export const stamp = () => Date.now().toString(36)

/** Shrinks a picture to a sensible size and turns it into a JPEG. */
export async function toJpeg(file: Blob, max = 1600, q = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise(r => c.toBlob(b => r(b!), 'image/jpeg', q))
}

export const mb = (n: number) => (n / 1048576).toFixed(1) + ' MB'

/* ---------- Turning a PDF or text file into chapters ---------- */
export type Chapter = { title: string; paras: string[] }

export function toChapters(raw: string): Chapter[] {
  const text = raw.replace(/\r/g, '').replace(/\f/g, '\n\n').replace(/-\n(?=[a-z])/g, '')
  const words = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty\\w*|thirty\\w*'
  const head = new RegExp('^(chapter|part|book|lesson|day|week)\\s+(\\d+|[ivxlc]+|' + words + ')\\b[\\s.:\\u2014-]*.{0,50}$', 'i')
  const items: { h: boolean; s: string }[] = []; let buf: string[] = []
  const flush = () => { if (buf.length) { const t = buf.join(' ').replace(/\s+/g, ' ').trim(); if (t && !/^\d{1,4}$/.test(t)) items.push({ h: false, s: t }); buf = [] } }
  for (const ln of text.split('\n')) {
    const l = ln.trim()
    if (!l) { flush(); continue }
    if (!buf.length && l.length < 70 && head.test(l)) { items.push({ h: true, s: l }); continue }
    buf.push(l)
  }
  flush()
  if (!items.length) return []
  const chs: Chapter[] = []; let cur: Chapter = { title: 'Beginning', paras: [] }
  for (const it of items) { if (it.h) { if (cur.paras.length) chs.push(cur); cur = { title: it.s, paras: [] } } else cur.paras.push(it.s) }
  if (cur.paras.length) chs.push(cur)
  if (chs.length >= 2) return chs
  const all = items.filter(i => !i.h).map(i => i.s); const out: Chapter[] = []; let acc: string[] = []; let n = 0
  for (const p of all) { acc.push(p); n += p.length; if (n > 4000) { out.push({ title: 'Part ' + (out.length + 1), paras: acc }); acc = []; n = 0 } }
  if (acc.length) out.push({ title: 'Part ' + (out.length + 1), paras: acc })
  return out
}

export type ReadResult = { chapters: Chapter[]; text: string; title?: string; author?: string; cover?: Blob; pages: number; fromBookmarks: boolean }

/** Turns one PDF page into text, keeping paragraph breaks (blank gaps, indented first lines, short last lines). */
function pageText(items: any[]): string {
  type L = { t: string; x: number; y: number; h: number; r: number }
  const lines: L[] = []; let cur: L | null = null
  for (const it of items) {
    if (it.str === undefined) continue
    const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || 10
    if (cur && Math.abs(y - cur.y) <= h * 0.5) { cur.t += it.str; cur.r = Math.max(cur.r, x + it.width); cur.h = Math.max(cur.h, h) }
    else { if (cur && cur.t.trim()) lines.push(cur); cur = { t: it.str, x, y, h, r: x + it.width } }
  }
  if (cur && cur.t.trim()) lines.push(cur)
  if (!lines.length) return ''
  const body = lines.filter(l => l.t.trim().length > 25); const ref = body.length ? body : lines
  const left = Math.min(...ref.map(l => l.x)), right = Math.max(...ref.map(l => l.r))
  let out = ''
  lines.forEach((l, k) => {
    if (k) { const pr = lines[k - 1]; const gap = pr.y - l.y
      const brk = gap < 0 || gap > Math.max(l.h, pr.h) * 1.75 || l.x > left + 6 || (pr.r < right - (right - left) * 0.15 && /[.!?:"”’)]$/.test(pr.t.trim()))
      out += brk ? '\n\n' : '\n' }
    out += l.t.trim() })
  return out
}

const paras = (t: string) => t.replace(/-\n(?=[a-z])/g, '').split(/\n{2,}/).map(p => p.replace(/\s+/g, ' ').trim()).filter(p => p && !/^\d{1,4}$/.test(p))
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9\u0B80-\u0BFF\u0D80-\u0DFF]+/g, ' ').trim()
const SKIP = /^(cover|front cover|about this book|table of contents|contents|title page|title|copyright|close|index(es)?|back cover|indexes)$/i

/** Uses the PDF's bookmarks (if it has them) as the chapter list. */
async function bookmarkChapters(doc: any, pages: string[]): Promise<Chapter[] | null> {
  let ol: any[] = (await doc.getOutline().catch(() => null)) || []
  if (ol.length < 3 && ol.some(o => o.items?.length >= 3)) ol = ol.flatMap(o => o.items?.length ? o.items : [o])
  const marks: { title: string; page: number }[] = []
  for (const o of ol) {
    const title = String(o.title || '').trim(); if (!title || SKIP.test(title)) continue
    try { const dest = typeof o.dest === 'string' ? await doc.getDestination(o.dest) : o.dest; if (!dest) continue; marks.push({ title, page: await doc.getPageIndex(dest[0]) }) } catch { /* skip */ }
  }
  if (marks.length < 2 || marks.some((m, i) => i && m.page < marks[i - 1].page)) return null
  const out: Chapter[] = []
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].page : pages.length
    let text = pages.slice(m.page, Math.max(end, m.page + 1)).join('\n\n')
    const at = text.toLowerCase().indexOf(m.title.toLowerCase().slice(0, 30)); if (at >= 0 && at < 400) text = text.slice(at + m.title.length)
    if (i + 1 < marks.length && marks[i + 1].page === m.page) { const nx = text.toLowerCase().indexOf(marks[i + 1].title.toLowerCase().slice(0, 30)); if (nx > 0) text = text.slice(0, nx) }
    let ps = paras(text); while (ps.length && norm(ps[0]) === norm(m.title)) ps = ps.slice(1)
    if (ps.length) out.push({ title: m.title, paras: ps })
  })
  return out.length >= 2 ? out : null
}

/** Cuts plain white margins off a page picture. */
function trimWhite(c: HTMLCanvasElement): HTMLCanvasElement {
  const g = c.getContext('2d')!; const { width: w, height: h } = c; const d = g.getImageData(0, 0, w, h).data
  const ink = (x: number, y: number) => { const i = (y * w + x) * 4; return d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235 }
  let t = 0, b = h - 1, l = 0, r = w - 1
  const row = (y: number) => { for (let x = 0; x < w; x += 2) if (ink(x, y)) return true; return false }
  const col = (x: number) => { for (let y = t; y <= b; y += 2) if (ink(x, y)) return true; return false }
  while (t < b && !row(t)) t++; while (b > t && !row(b)) b--; while (l < r && !col(l)) l++; while (r > l && !col(r)) r--
  if (r - l < w * 0.3 || b - t < h * 0.3) return c
  const o = document.createElement('canvas'); o.width = r - l + 1; o.height = b - t + 1; o.getContext('2d')!.drawImage(c, l, t, o.width, o.height, 0, 0, o.width, o.height); return o
}

const cleanAuthor = (a?: string) => { if (!a) return undefined; let s = a.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim(); const m = s.match(/^([^,]+),\s*([^,]+)$/); if (m) s = m[2] + ' ' + m[1]; return s.length > 2 && s.length < 60 ? s : undefined }

/** Reads a PDF in the browser: chapters, title, author and a cover picture from page 1. */
export async function readPdf(file: File, onPage: (n: number, of: number) => void): Promise<ReadResult> {
  const pdfjs: any = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.js?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) { onPage(i, doc.numPages); const page = await doc.getPage(i); pages.push(pageText((await page.getTextContent()).items)) }
  const text = pages.join('\n\n')
  let title: string | undefined, author: string | undefined
  try { const m = await doc.getMetadata(); title = (m.info as any)?.Title?.trim() || undefined; author = (m.info as any)?.Author?.trim() || undefined } catch { /* none */ }
  author = cleanAuthor(author) || cleanAuthor(text.slice(0, 3000).match(/Author\(?s?\)?:\s*\n*\s*([^\n]+)/i)?.[1]) || cleanAuthor(text.slice(0, 1500).match(/^\s*by\s+([A-Z][^\n]{2,50})$/m)?.[1])
  let cover: Blob | undefined
  try {
    const page = await doc.getPage(1); const v0 = page.getViewport({ scale: 1 }); const vp = page.getViewport({ scale: 900 / v0.width })
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height
    await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise
    const t = trimWhite(c); cover = await new Promise<Blob>(r => t.toBlob(b => r(b!), 'image/jpeg', 0.85))
  } catch { /* no cover */ }
  const bm = await bookmarkChapters(doc, pages)
  return { chapters: bm || toChapters(text), text, title, author, cover, pages: doc.numPages, fromBookmarks: !!bm }
}

export const detectLang = (t: string) => {
  const s = t.slice(0, 20000); const ta = (s.match(/[஀-௿]/g) || []).length; const si = (s.match(/[඀-෿]/g) || []).length
  const n = Math.max(1, s.replace(/\s/g, '').length)
  return ta / n > 0.2 ? 'Tamil' : si / n > 0.2 ? 'Sinhala' : 'English'
}

/* ---------- Suggesting a category ---------- */
const KEYS: Record<string, string[]> = {
  'Prayer': ['pray', 'prayer', 'intercession', 'petition', 'fasting'],
  'Salvation': ['salvation', 'saved', 'sinner', 'repent', 'born again', 'redeem', 'gospel', 'eternal life'],
  'Grace': ['grace', 'mercy', 'forgive', 'unmerited'],
  'Faith': ['faith', 'believe', 'trust in god', 'doubt'],
  'Holy Spirit': ['holy spirit', 'spirit of god', 'anointing', 'gifts of the spirit', 'pentecost'],
  'Christian Living': ['obedience', 'holiness', 'daily life', 'character', 'temptation', 'christian life'],
  'Discipleship': ['disciple', 'follow jesus', 'spiritual growth', 'mature'],
  'Family & Marriage': ['marriage', 'husband', 'wife', 'children', 'family', 'parent'],
  'Worship': ['worship', 'praise', 'sing', 'hymn'],
  'Evangelism & Mission': ['evangel', 'witness', 'mission', 'great commission', 'soul winning'],
  'Leadership & Ministry': ['leader', 'ministry', 'pastor', 'serve the church'],
  'Bible Study': ['commentary', 'exposition', 'study of', 'the book of', 'verse by verse'],
  'Biography': ['was born', 'his life', 'her life', 'childhood', 'biography', 'his death'],
  'Devotional': ['devotion', 'morning', 'evening', 'day 1', 'reflect', 'meditat'],
  'Hope & Comfort': ['suffering', 'comfort', 'grief', 'hope', 'anxiety', 'fear', 'peace'],
}
export const DEFAULT_CATS = Object.keys(KEYS)

export function suggestCategory(title: string, text: string, existing: string[]): { cat: string; why: string } {
  const body = (title + ' ').repeat(20).toLowerCase() + text.slice(0, 60000).toLowerCase()
  const count = (w: string) => { let n = 0, i = 0; while ((i = body.indexOf(w, i)) !== -1) { n++; i += w.length } return n }
  const table: Record<string, string[]> = { ...KEYS }
  for (const c of existing) if (!table[c]) table[c] = [c.toLowerCase()]
  let best = 'Christian Living', score = 0, why = ''
  for (const [cat, ws] of Object.entries(table)) {
    const hits = ws.map(w => [w, count(w)] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    const s = hits.reduce((a, [, n]) => a + n, 0) / Math.sqrt(ws.length)
    if (s > score) { score = s; best = cat; why = hits.slice(0, 3).map(([w, n]) => `“${w}” ×${n}`).join(', ') }
  }
  return { cat: best, why: why ? 'It mentions ' + why : 'No strong match, so this is a general guess' }
}
