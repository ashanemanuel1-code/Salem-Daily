import { useEffect, useState, type ReactNode } from 'react'
import { parseUsfx, validateBible, BOOK_LIST, type Bible, type BookMeta, type GTheme, type Plan } from '../App'
import { PlanEditor } from './PlanEditor'
import { B, sb, init, loadFiles, loadData, saveData, uploadMedia, removeMedia, slug, stamp, toJpeg, mb, toChapters, readPdf, detectLang, suggestCategory, DEFAULT_CATS, type Chapter } from './lib'

type Toast = (m: string, bad?: boolean) => void
const inp = 'w-full rounded-lg px-3 py-2'
const lbl = 'block text-xs opacity-70 mb-1'
const move = <T,>(a: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= a.length) return a; const b = [...a];[b[i], b[j]] = [b[j], b[i]]; return b }

function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="block"><span className={lbl}>{label}</span>{children}</label> }
function Order({ i, n, on, del }: { i: number; n: number; on: (d: number) => void; del: () => void }) {
  return <span className="flex gap-1 flex-none"><button className="sd-chip" disabled={i === 0} onClick={() => on(-1)} aria-label="Move up">↑</button><button className="sd-chip" disabled={i === n - 1} onClick={() => on(1)} aria-label="Move down">↓</button><button className="sd-chip" onClick={del} aria-label="Delete">🗑</button></span>
}
function PublishBar({ dirty, busy, onPublish, label = 'Publish changes' }: { dirty: boolean; busy: boolean; onPublish: () => void; label?: string }) {
  return <div className="adm-bar"><span className="text-sm opacity-80">{busy ? 'Publishing…' : dirty ? '● Unpublished changes' : '✓ Everything is published'}</span><button className="sd-btn" disabled={!dirty || busy} onClick={onPublish}>{label}</button></div>
}
function PickFile({ accept, label, onFile, busy }: { accept: string; label: string; onFile: (f: File) => void; busy?: boolean }) {
  return <label className={'sd-btn inline-block cursor-pointer' + (busy ? ' opacity-50 pointer-events-none' : '')}>{label}<input type="file" accept={accept} className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} /></label>
}

/** Loads one data file, keeps an editable copy, and publishes it back. */
function useDoc<T>(path: string, fallback: T, toast: Toast) {
  const [v, setV] = useState<T | null>(null); const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => { loadData<T>(path, fallback).then(setV) }, [path])
  const set = (n: T) => { setV(n); setDirty(true) }
  const publish = async (n: T | null = v) => { if (!n) return; setBusy(true); try { await saveData(path, n); setV(n); setDirty(false); toast('Published. Readers see it the next time they open the app.') } catch (e: any) { toast(e.message, true) } setBusy(false) }
  return { v, set, dirty, busy, publish }
}

/* ---------------- Home & look ---------------- */
function HomeTab({ toast }: { toast: Toast }) {
  const d = useDoc<any>('theme.json', {}, toast); const [up, setUp] = useState(false)
  if (!d.v) return <p>Loading…</p>
  const t = d.v; const hero: string[] = ([] as string[]).concat(t.hero || []); const set = (p: object) => d.set({ ...t, ...p })
  const addBanner = async (f: File) => { setUp(true); try { const url = await uploadMedia('images', `banner-${stamp()}.jpg`, await toJpeg(f, 1920), 'image/jpeg'); set({ hero: [...hero, url] }); toast('Picture added. Tap Publish to show it in the app.') } catch (e: any) { toast(e.message, true) } setUp(false) }
  const img = (u: string) => /^https?:/.test(u) ? u : B + u
  return <div className="space-y-4">
    <div className="sd-card space-y-3"><h3 className="sd-gold font-semibold">App name and welcome line</h3>
      <Field label="App name"><input className={inp} value={t.appName || ''} onChange={e => set({ appName: e.target.value })} /></Field>
      <Field label="Line under 'Hello, name'"><input className={inp} value={t.tagline || ''} onChange={e => set({ tagline: e.target.value })} /></Field></div>
    <div className="sd-card space-y-3"><h3 className="sd-gold font-semibold">Cover pictures on the Home page</h3><p className="text-xs opacity-70">When there is more than one, they change every 6 seconds. Wide pictures (16:9) look best.</p>
      {hero.map((u, i) => <div key={u + i} className="flex gap-2 items-center"><img src={img(u)} alt="" className="w-28 h-16 object-cover rounded-lg flex-none" /><span className="flex-1 text-xs opacity-60">Picture {i + 1}</span><Order i={i} n={hero.length} on={k => set({ hero: move(hero, i, k) })} del={() => { if (confirm('Remove this picture?')) { set({ hero: hero.filter((_, k) => k !== i) }); removeMedia(u) } }} /></div>)}
      <PickFile accept="image/*" label={up ? 'Uploading…' : '+ Add a picture'} busy={up} onFile={addBanner} /></div>
    <div className="sd-card space-y-3"><h3 className="sd-gold font-semibold">Colours and seasons</h3>
      <Field label="Main colour"><div className="flex gap-2 items-center">{['#d4a017', '#38bdf8', '#fb7185', '#4ade80', '#a78bfa'].map(c => <button key={c} className="w-8 h-8 rounded-full" style={{ background: c, boxShadow: (t.gold || '#d4a017') === c ? '0 0 0 3px var(--ink)' : 'none' }} onClick={() => set({ gold: c })} />)}<input type="color" value={t.gold || '#d4a017'} onChange={e => set({ gold: e.target.value })} /></div></Field>
      <Field label="🎄 Christmas look"><div className="flex gap-2">{[['auto', 'Automatic (1 Dec – 6 Jan)'], ['on', 'Always on'], ['off', 'Off']].map(([k, l]) => <button key={k} className={'sd-chip' + ((t.christmas || 'auto') === k ? ' on' : '')} onClick={() => set({ christmas: k })}>{l}</button>)}</div></Field></div>
    <div className="sd-card space-y-3"><h3 className="sd-gold font-semibold">Church contact</h3>
      <Field label="WhatsApp number with country code, digits only (e.g. 94771234567)"><input className={inp} inputMode="numeric" value={t.contact?.whatsapp || ''} onChange={e => set({ contact: { ...t.contact, whatsapp: e.target.value.replace(/\D/g, '') } })} /></Field>
      <Field label="Email"><input className={inp} type="email" value={t.contact?.email || ''} onChange={e => set({ contact: { ...t.contact, email: e.target.value } })} /></Field></div>
    <PublishBar dirty={d.dirty} busy={d.busy} onPublish={() => d.publish()} />
  </div>
}

/* ---------------- Announcements ---------------- */
type Notice = { id: string; emoji?: string; title: string; text?: string; link?: string; image?: string; until?: string }
function NewsTab({ toast }: { toast: Toast }) {
  const d = useDoc<Notice[]>('announcements.json', [], toast); const [up, setUp] = useState('')
  if (!d.v) return <p>Loading…</p>
  const list = d.v; const set = (i: number, p: Partial<Notice>) => d.set(list.map((x, k) => k === i ? { ...x, ...p } : x))
  const pic = async (i: number, f: File) => { setUp(list[i].id); try { set(i, { image: await uploadMedia('images', `news-${stamp()}.jpg`, await toJpeg(f, 1400), 'image/jpeg') }) } catch (e: any) { toast(e.message, true) } setUp('') }
  const today = new Date().toLocaleDateString('en-CA')
  return <div className="space-y-4"><p className="text-sm opacity-70">Announcements show at the top of the Home page. Readers can close them with ✕.</p>
    {list.map((n, i) => <div key={n.id} className="sd-card space-y-2"><div className="flex gap-2 items-center"><input className="rounded-lg px-2 py-2 w-14 text-center" value={n.emoji || ''} placeholder="📢" onChange={e => set(i, { emoji: e.target.value })} /><input className={inp} placeholder="Title" value={n.title} onChange={e => set(i, { title: e.target.value })} /><Order i={i} n={list.length} on={k => d.set(move(list, i, k))} del={() => confirm('Delete this announcement?') && d.set(list.filter((_, k) => k !== i))} /></div>
      <textarea className={inp} rows={3} placeholder="Message" value={n.text || ''} onChange={e => set(i, { text: e.target.value })} />
      <input className={inp} placeholder="Link (optional), e.g. a YouTube or Google Form link" value={n.link || ''} onChange={e => set(i, { link: e.target.value.trim() })} />
      <div className="flex flex-wrap gap-2 items-center">{n.image && <img src={n.image} alt="" className="w-20 h-12 object-cover rounded" />}<PickFile accept="image/*" label={up === n.id ? 'Uploading…' : n.image ? 'Change picture' : '+ Picture'} busy={up === n.id} onFile={f => pic(i, f)} />{n.image && <button className="sd-chip" onClick={() => set(i, { image: '' })}>Remove picture</button>}</div>
      <label className="flex items-center gap-2 text-sm">Show until <input type="date" className="rounded-lg px-2 py-1" value={n.until || ''} onChange={e => set(i, { until: e.target.value })} /><span className="text-xs opacity-60">{!n.until ? '(always)' : n.until < today ? '(ended)' : ''}</span></label></div>)}
    <button className="sd-chip" onClick={() => d.set([{ id: 'n' + stamp(), emoji: '📢', title: '' }, ...list])}>+ New announcement</button>
    <PublishBar dirty={d.dirty} busy={d.busy} onPublish={() => d.publish()} />
  </div>
}

/* ---------------- Books ---------------- */
type Draft = { meta: BookMeta; chapters: Chapter[]; coverBlob?: Blob; coverUrl?: string; pdfFile?: File; allowPdf: boolean; why: string; pages?: number }
function BookForm({ meta, cats, why, set, coverSrc, onCover }: { meta: BookMeta; cats: string[]; why?: string; set: (p: Partial<BookMeta>) => void; coverSrc?: string; onCover: (f: File) => void }) {
  return <div className="flex gap-3 flex-wrap sm:flex-nowrap">
    <div className="space-y-2 flex-none w-28">{coverSrc ? <img src={coverSrc} alt="" className="w-28 rounded-lg shadow" /> : <div className="w-28 h-40 rounded-lg grid place-items-center text-4xl" style={{ background: 'rgba(255,255,255,.06)' }}>📕</div>}<PickFile accept="image/*" label="Cover…" onFile={onCover} /></div>
    <div className="flex-1 min-w-0 space-y-2">
      <Field label="Title"><input className={inp} value={meta.title} onChange={e => set({ title: e.target.value })} /></Field>
      <Field label="Author"><input className={inp} value={meta.author || ''} onChange={e => set({ author: e.target.value })} /></Field>
      <Field label="Category"><input className={inp} list="adm-cats" value={meta.category || ''} onChange={e => set({ category: e.target.value })} /><datalist id="adm-cats">{cats.map(c => <option key={c} value={c} />)}</datalist>{why && <span className="block text-xs mt-1 opacity-70">💡 Suggested: {why}</span>}</Field>
      <div className="grid grid-cols-2 gap-2"><Field label="Language"><select className={inp} value={meta.language || 'English'} onChange={e => set({ language: e.target.value })}>{['English', 'Tamil', 'Sinhala'].map(l => <option key={l}>{l}</option>)}</select></Field><Field label="Rights"><input className={inp} placeholder="e.g. Public domain" value={meta.license || ''} onChange={e => set({ license: e.target.value })} /></Field></div>
      <Field label="Short description"><textarea className={inp} rows={3} value={meta.description || ''} onChange={e => set({ description: e.target.value })} /></Field>
    </div></div>
}

function BooksTab({ toast }: { toast: Toast }) {
  const d = useDoc<BookMeta[]>('books/books.json', [], toast)
  const [draft, setDraft] = useState<Draft | null>(null); const [prog, setProg] = useState(''); const [edit, setEdit] = useState<number | null>(null); const [showCh, setShowCh] = useState(false)
  if (!d.v) return <p>Loading…</p>
  const list = d.v; const cats = Array.from(new Set([...list.map(b => b.category).filter(Boolean) as string[], ...DEFAULT_CATS]))
  const read = async (f: File) => {
    try {
      let text = '', title: string | undefined, author: string | undefined, cover: Blob | undefined, pages: number | undefined, chapters: Chapter[]
      if (/\.pdf$/i.test(f.name)) { setProg('Opening the PDF…'); const r = await readPdf(f, (n, of) => setProg(`Reading page ${n} of ${of}…`)); ({ text, title, author, cover, pages, chapters } = r) }
      else { text = await f.text(); chapters = toChapters(text) }
      if (!chapters.length) { setProg(''); return toast('No readable text was found. This PDF may be scanned pictures of pages, which the app cannot turn into text.', true) }
      const t = title && title.length > 2 && !/untitled|microsoft|\.docx?$/i.test(title) ? title : f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
      const s = suggestCategory(t, text, list.map(b => b.category || '').filter(Boolean))
      const first = chapters.flatMap(c => c.paras).find(p => p.length > 120 && !/author|publisher|copyright|isbn|all rights/i.test(p)) || ''
      setDraft({ meta: { id: '', title: t, author: author || '', category: s.cat, language: detectLang(text), license: '', description: first.length > 220 ? first.slice(0, 217).replace(/\s\S*$/, '') + '…' : first }, chapters, coverBlob: cover, pdfFile: /\.pdf$/i.test(f.name) ? f : undefined, allowPdf: /\.pdf$/i.test(f.name) && f.size < 50e6, why: `${s.cat}. ${s.why}.`, pages })
      setShowCh(false)
    } catch (e: any) { toast('Could not read this file: ' + (e?.message || e), true) }
    setProg('')
  }
  const publishNew = async () => {
    if (!draft) return; const m = draft.meta; if (!m.title.trim()) return toast('Please give the book a title', true)
    let id = slug(m.title); while (list.some(b => b.id === id)) id += '-2'
    try {
      setProg('Uploading the cover…'); const cover = draft.coverBlob ? await uploadMedia('covers', `${id}-${stamp()}.jpg`, await toJpeg(draft.coverBlob, 900), 'image/jpeg') : undefined
      let pdf: string | undefined; if (draft.allowPdf && draft.pdfFile) { setProg(`Uploading the PDF (${mb(draft.pdfFile.size)})…`); pdf = await uploadMedia('books', `${id}.pdf`, draft.pdfFile, 'application/pdf') }
      setProg('Saving the chapters…'); await saveData(`books/${id}.json`, { chapters: draft.chapters })
      const meta: BookMeta = { ...m, id, title: m.title.trim(), ...(cover ? { cover } : {}), ...(pdf ? { pdf } : {}) }
      await d.publish([meta, ...list]); setDraft(null)
    } catch (e: any) { toast(e.message, true) }
    setProg('')
  }
  const changeCover = async (i: number, f: File) => { setProg('Uploading the cover…'); try { const url = await uploadMedia('covers', `${list[i].id}-${stamp()}.jpg`, await toJpeg(f, 900), 'image/jpeg'); d.set(list.map((b, k) => k === i ? { ...b, cover: url } : b)) } catch (e: any) { toast(e.message, true) } setProg('') }
  const img = (u?: string) => u ? (/^https?:/.test(u) ? u : B + u) : undefined

  if (draft) return <div className="space-y-4"><h3 className="font-bold">New book · check the details</h3>
    <div className="sd-card"><BookForm meta={draft.meta} cats={cats} why={draft.why} set={p => setDraft({ ...draft, meta: { ...draft.meta, ...p } })} coverSrc={draft.coverBlob ? URL.createObjectURL(draft.coverBlob) : undefined} onCover={f => setDraft({ ...draft, coverBlob: f })} /></div>
    <div className="sd-card space-y-2"><div className="flex justify-between items-center"><b>{draft.chapters.length} chapters found{draft.pages ? ` in ${draft.pages} pages` : ''}</b><button className="sd-chip" onClick={() => setShowCh(!showCh)}>{showCh ? 'Hide' : 'Check & rename'}</button></div>
      {showCh && draft.chapters.map((c, i) => <div key={i} className="flex gap-2 items-center"><span className="text-xs opacity-60 w-6">{i + 1}</span><input className={inp} value={c.title} onChange={e => setDraft({ ...draft, chapters: draft.chapters.map((x, k) => k === i ? { ...x, title: e.target.value } : x) })} /><span className="text-xs opacity-60 flex-none">{c.paras.length} ¶</span></div>)}
      {draft.pdfFile && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.allowPdf} disabled={draft.pdfFile.size >= 50e6} onChange={e => setDraft({ ...draft, allowPdf: e.target.checked })} /> Let readers download the PDF too ({mb(draft.pdfFile.size)}{draft.pdfFile.size >= 50e6 ? ', too big' : ''})</label>}</div>
    <p className="text-xs opacity-60">Only publish books you have the right to share, such as public-domain books or your church's own writing.</p>
    <div className="flex gap-2"><button className="sd-btn flex-1" disabled={!!prog} onClick={publishNew}>{prog || '📚 Publish this book'}</button><button className="sd-chip" disabled={!!prog} onClick={() => setDraft(null)}>Cancel</button></div></div>

  return <div className="space-y-4">
    <div className="sd-card space-y-2"><h3 className="sd-gold font-semibold">Add a book</h3><p className="text-sm opacity-80">Choose a PDF (or a .txt file). The app reads it, splits it into chapters, suggests a category and makes a cover from the first page. You check everything before it's published.</p>
      <PickFile accept=".pdf,.txt,application/pdf,text/plain" label={prog || '+ Choose a PDF'} busy={!!prog} onFile={read} /></div>
    {!list.length && <p className="text-sm opacity-70">No books yet.</p>}
    {list.map((b, i) => <div key={b.id} className="sd-card space-y-2">{edit === i
      ? <><BookForm meta={b} cats={cats} set={p => d.set(list.map((x, k) => k === i ? { ...x, ...p } : x))} coverSrc={img(b.cover)} onCover={f => changeCover(i, f)} /><button className="sd-chip" onClick={() => setEdit(null)}>Done</button></>
      : <div className="flex gap-3 items-center">{b.cover ? <img src={img(b.cover)} alt="" className="w-11 h-16 object-cover rounded flex-none" /> : <span className="text-3xl">📕</span>}<div className="flex-1 min-w-0"><b className="sd-gold block truncate">{b.title}</b><span className="text-xs opacity-70">{[b.author, b.category, b.language].filter(Boolean).join(' · ')}</span></div>
        <span className="flex flex-col gap-1 items-end"><button className="sd-chip" onClick={() => setEdit(i)}>✎ Edit</button><Order i={i} n={list.length} on={k => d.set(move(list, i, k))} del={() => { if (confirm(`Remove “${b.title}” from the app?`)) { d.set(list.filter((_, k) => k !== i)); removeMedia(b.cover); removeMedia(b.pdf) } }} /></span></div>}</div>)}
    <PublishBar dirty={d.dirty} busy={d.busy} onPublish={() => d.publish()} />
  </div>
}

/* ---------------- Bibles ---------------- */
type Entry = { id: string; name: string; language: string; path: string }
function BiblesTab({ toast }: { toast: Toast }) {
  const d = useDoc<Entry[]>('bibles/index.json', [], toast); const [nb, setNb] = useState<Bible | null>(null); const [prog, setProg] = useState('')
  if (!d.v) return <p>Loading…</p>
  const list = d.v
  const read = async (f: File) => {
    setProg('Reading the file…')
    try {
      const txt = await f.text(); let b: Bible
      if (/^\s*</.test(txt)) { const r = parseUsfx(txt); if (typeof r === 'string') throw new Error(r); b = { meta: { id: '', name: f.name.replace(/\.[^.]+$/, ''), language: detectLang(r.books[0]?.chapters[0]?.join(' ') || ''), license: '' }, books: r.books } }
      else { b = JSON.parse(txt); if (!b?.meta) b = { meta: { id: '', name: f.name.replace(/\.[^.]+$/, ''), language: 'English' }, books: (b as any)?.books } as Bible }
      if (!Array.isArray(b.books) || !b.books.length) throw new Error('No Bible books were found in this file')
      setNb({ ...b, meta: { ...b.meta, id: b.meta.id || slug(b.meta.name).slice(0, 12) } })
    } catch (e: any) { toast('Could not read this Bible: ' + (e?.message || e), true) }
    setProg('')
  }
  const publish = async () => {
    if (!nb) return; const id = slug(nb.meta.id); const b: Bible = { ...nb, meta: { ...nb.meta, id } }; const err = validateBible(b); if (err) return toast('This Bible has a problem: ' + err, true)
    const body = JSON.stringify(b); setProg(`Uploading ${mb(body.length)}… keep this page open`)
    try { await saveData(`bibles/${id}.json`, b); await d.publish([...list.filter(x => x.id !== id), { id, name: b.meta.name, language: b.meta.language, path: id + '.json' }]); setNb(null) } catch (e: any) { toast(e.message, true) }
    setProg('')
  }
  const setM = (p: Partial<Bible['meta']>) => nb && setNb({ ...nb, meta: { ...nb.meta, ...p } })
  if (nb) return <div className="space-y-4"><h3 className="font-bold">New Bible · check the details</h3>
    <div className="sd-card space-y-2"><p className="text-sm">{nb.books.length} books · {nb.books.reduce((a, x) => a + x.chapters.length, 0)} chapters · starts with {nb.books[0].name}</p>
      <Field label="Name shown to readers"><input className={inp} value={nb.meta.name} onChange={e => setM({ name: e.target.value })} /></Field>
      <div className="flex gap-2"><Field label="Short code (letters only)"><input className={inp} value={nb.meta.id} onChange={e => setM({ id: e.target.value })} /></Field><Field label="Language"><select className={inp} value={nb.meta.language} onChange={e => setM({ language: e.target.value })}>{['English', 'Tamil', 'Sinhala'].map(l => <option key={l}>{l}</option>)}</select></Field></div>
      <Field label="Rights / licence"><input className={inp} placeholder="e.g. Public domain" value={nb.meta.license || ''} onChange={e => setM({ license: e.target.value })} /></Field>
      {list.some(x => x.id === slug(nb.meta.id)) && <p className="text-xs" style={{ color: '#fbbf24' }}>A Bible with this code already exists. Publishing will replace it.</p>}</div>
    <p className="text-xs opacity-60">Only add Bible translations you have permission to share. Many (like NIV and NKJV) are copyrighted.</p>
    <div className="flex gap-2"><button className="sd-btn flex-1" disabled={!!prog} onClick={publish}>{prog || '📖 Publish this Bible'}</button><button className="sd-chip" disabled={!!prog} onClick={() => setNb(null)}>Cancel</button></div></div>
  return <div className="space-y-4">
    <div className="sd-card space-y-2"><h3 className="sd-gold font-semibold">Add a Bible</h3><p className="text-sm opacity-80">Choose a Bible file in USFX/XML (for example from ebible.org) or the app's JSON format. It is checked and converted automatically.</p>
      <PickFile accept=".json,.xml,application/json,text/xml" label={prog || '+ Choose a Bible file'} busy={!!prog} onFile={read} /></div>
    <p className="text-sm opacity-70">The first Bible is the one new readers start with.</p>
    {list.map((b, i) => <div key={b.id} className="sd-card flex gap-2 items-center"><div className="flex-1 min-w-0 space-y-1"><input className={inp} value={b.name} onChange={e => d.set(list.map((x, k) => k === i ? { ...x, name: e.target.value } : x))} /><span className="text-xs opacity-60">{b.language} · code {b.id}</span></div><Order i={i} n={list.length} on={k => d.set(move(list, i, k))} del={() => confirm(`Remove “${b.name}” from the Bible list?`) && d.set(list.filter((_, k) => k !== i))} /></div>)}
    <PublishBar dirty={d.dirty} busy={d.busy} onPublish={() => d.publish()} />
  </div>
}

/* ---------------- Plans ---------------- */
function PlansTab({ toast }: { toast: Toast }) {
  const d = useDoc<Plan[]>('plans/plans.json', [], toast)
  if (!d.v) return <p>Loading…</p>
  return <div className="space-y-4"><PlanEditor plans={d.v} setPlans={d.set} /><PublishBar dirty={d.dirty} busy={d.busy} onPublish={() => d.publish()} /></div>
}

/* ---------------- Games ---------------- */
function GamesTab({ toast }: { toast: Toast }) {
  const d = useDoc<GTheme[]>('games.json', [], toast); const [open, setOpen] = useState(-1)
  if (!d.v) return <p>Loading…</p>
  const list = d.v; const set = (i: number, p: Partial<GTheme>) => d.set(list.map((x, k) => k === i ? { ...x, ...p } : x))
  return <div className="space-y-4"><p className="text-sm opacity-70">Each topic has words for the word games (with a clue) and quiz questions (one right answer, three wrong ones).</p>
    {list.map((g, i) => <div key={i} className="sd-card space-y-3"><div className="flex gap-2 items-center"><span className="text-2xl">{g.emoji}</span><b className="flex-1 min-w-0 truncate">{g.name || 'New topic'}</b><span className="text-xs opacity-60">{g.words.length} words · {g.quiz.length} questions</span></div>
      <div className="flex gap-2 justify-end"><button className="sd-chip" onClick={() => setOpen(open === i ? -1 : i)}>{open === i ? 'Close' : '✎ Edit'}</button><Order i={i} n={list.length} on={k => { d.set(move(list, i, k)); setOpen(-1) }} del={() => confirm(`Delete the topic “${g.name}”?`) && d.set(list.filter((_, k) => k !== i))} /></div>
      {open === i && <div className="space-y-3">
        <div className="flex gap-2"><input className="rounded-lg px-2 py-2 w-14 text-center" value={g.emoji} onChange={e => set(i, { emoji: e.target.value })} /><input className={inp} placeholder="Topic name" value={g.name} onChange={e => set(i, { name: e.target.value })} /></div>
        <textarea className={inp} rows={2} placeholder="Short introduction" value={g.intro} onChange={e => set(i, { intro: e.target.value })} />
        <Field label="Related Bible books (comma separated)"><input className={inp} list="adm-books" value={(g.books || []).join(', ')} onChange={e => set(i, { books: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} /><datalist id="adm-books">{BOOK_LIST.map(b => <option key={b} value={b} />)}</datalist></Field>
        <b className="block text-sm">Words and clues</b>
        {g.words.map(([w, c], k) => <div key={k} className="flex gap-2"><input className="rounded-lg px-2 py-2 w-32 uppercase" placeholder="WORD" value={w} onChange={e => set(i, { words: g.words.map((x, j) => j === k ? [e.target.value.toUpperCase().replace(/[^A-Z]/g, ''), x[1]] : x) })} /><input className={inp} placeholder="Clue" value={c} onChange={e => set(i, { words: g.words.map((x, j) => j === k ? [x[0], e.target.value] : x) })} /><button className="sd-chip" onClick={() => set(i, { words: g.words.filter((_, j) => j !== k) })}>🗑</button></div>)}
        <button className="sd-chip" onClick={() => set(i, { words: [...g.words, ['', '']] })}>+ Word</button>
        <b className="block text-sm">Quiz questions</b>
        {g.quiz.map(([q, a, wr], k) => { const sq = (p: [string, string, string[]]) => set(i, { quiz: g.quiz.map((x, j) => j === k ? p : x) })
          return <div key={k} className="space-y-1 border-t border-white/10 pt-2"><div className="flex gap-2"><input className={inp} placeholder="Question" value={q} onChange={e => sq([e.target.value, a, wr])} /><button className="sd-chip" onClick={() => set(i, { quiz: g.quiz.filter((_, j) => j !== k) })}>🗑</button></div>
            <input className={inp} placeholder="✓ Right answer" value={a} onChange={e => sq([q, e.target.value, wr])} style={{ borderColor: '#4ade80' }} />
            <div className="grid grid-cols-3 gap-1">{[0, 1, 2].map(n => <input key={n} className="rounded-lg px-2 py-2" placeholder={'✗ Wrong ' + (n + 1)} value={wr[n] || ''} onChange={e => { const w2 = [...wr]; w2[n] = e.target.value; sq([q, a, w2]) }} />)}</div></div> })}
        <button className="sd-chip" onClick={() => set(i, { quiz: [...g.quiz, ['', '', ['', '', '']]] })}>+ Question</button></div>}</div>)}
    <button className="sd-chip" onClick={() => { d.set([...list, { name: '', emoji: '⭐', intro: '', books: [], words: [], quiz: [] }]); setOpen(list.length) }}>+ New topic</button>
    <PublishBar dirty={d.dirty} busy={d.busy} onPublish={() => {
      const bad = list.find(g => !g.name.trim() || g.words.some(([w, c]) => !w || !c) || g.quiz.some(([q, a, w]) => !q || !a || w.filter(Boolean).length < 3))
      if (bad) return toast(`Please finish “${bad.name || 'New topic'}”: every word needs a clue, and every question needs a right answer and three wrong ones.`, true)
      d.publish()
    }} />
  </div>
}

/* ---------------- Shell: setup, sign-in, tabs ---------------- */
const TABS: [string, string, (p: { toast: Toast }) => JSX.Element][] = [['home', '🏠 Home', HomeTab], ['news', '📢 News', NewsTab], ['books', '📚 Books', BooksTab], ['bibles', '📖 Bibles', BiblesTab], ['plans', '📅 Plans', PlansTab], ['games', '🎮 Games', GamesTab]]

export default function Admin() {
  const [state, setState] = useState<'load' | 'setup' | 'login' | 'denied' | 'ok'>('load'); const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState('')
  const [tab, setTab] = useState(() => location.hash.slice(1) || 'home'); const [toast, setToast] = useState<{ m: string; bad?: boolean } | null>(null)
  const say: Toast = (m, bad) => { setToast({ m, bad }); setTimeout(() => setToast(t => t?.m === m ? null : t), bad ? 9000 : 4000) }
  const check = async () => {
    const { data } = await sb!.auth.getSession(); if (!data.session) return setState('login')
    const r = await sb!.from('admins').select('email'); if (r.error || !r.data?.length) return setState('denied')
    await loadFiles(); setState('ok')
  }
  useEffect(() => { document.documentElement.dataset.theme = 'dark'; init().then(ok => ok ? check() : setState('setup')) }, [])
  useEffect(() => { location.hash = tab }, [tab])
  const login = async () => { setErr(''); const { error } = await sb!.auth.signInWithPassword({ email: email.trim(), password: pw }); if (error) return setErr(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message); check() }
  const out = async () => { await sb!.auth.signOut(); setState('login') }
  const [seen, setSeen] = useState<string[]>([]); useEffect(() => { if (!seen.includes(tab)) setSeen([...seen, tab]) }, [tab])
  const shell = (c: ReactNode) => <div className="min-h-screen grid place-items-center p-6"><div className="max-w-sm w-full space-y-4 text-center"><img src={B + 'icons/icon.png'} alt="" className="w-20 h-20 mx-auto rounded-2xl" /><h1 className="text-2xl font-bold sd-gold">Salem Daily Admin</h1>{c}</div></div>
  if (state === 'load') return shell(<p className="opacity-70">Loading…</p>)
  if (state === 'setup') return shell(<div className="sd-card text-left text-sm space-y-2"><p><b>Almost ready.</b> The admin isn't connected to Supabase yet.</p><p>Put your Supabase Project URL and anon key into <code>public/data/supabase.json</code> on GitHub (one time only). See <b>ADMIN-SETUP.md</b> in the repository.</p></div>)
  if (state === 'login' || state === 'denied') return shell(<div className="sd-card text-left space-y-3">{state === 'denied' && <p className="text-sm" style={{ color: '#fca5a5' }}>This account is not on the admin list. Ask the main admin to add your email, or sign in with another account.</p>}
    <Field label="Email"><input className={inp} type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></Field>
    <Field label="Password"><input className={inp} type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && login()} /></Field>
    {err && <p className="text-sm" style={{ color: '#fca5a5' }}>{err}</p>}<button className="sd-btn w-full" onClick={login}>Sign in</button>{state === 'denied' && <button className="sd-chip w-full" onClick={out}>Sign out</button>}</div>)
  return <div className="max-w-2xl mx-auto p-4 pb-28 space-y-4">
    <header className="flex items-center gap-3"><img src={B + 'icons/icon.png'} alt="" className="w-9 h-9 rounded-xl" /><h1 className="font-bold sd-gold flex-1">Salem Daily Admin</h1><a className="sd-chip" href={B} target="_blank" rel="noreferrer">Open app ↗</a><button className="sd-chip" onClick={out}>Sign out</button></header>
    <div className="adm-tabs">{TABS.map(([k, l]) => <button key={k} className={'sd-chip' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}</div>
    {TABS.filter(([k]) => seen.includes(k) || k === tab).map(([k, , C]) => <div key={k} className={tab === k ? 'rise' : 'hidden'}><C toast={say} /></div>)}
    {toast && <div className="adm-toast" style={{ background: toast.bad ? '#7f1d1d' : '#14532d' }} onClick={() => setToast(null)}>{toast.m}</div>}
  </div>
}
