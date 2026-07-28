import { useState, useRef, useMemo } from 'react'
import {
  UploadCloud, FileText, FileSpreadsheet, File, Filter, Tags,
  Network, CheckCircle2, Loader2,
} from 'lucide-react'
import { PageHeader, Card, Badge, Button, ProgressBar, KpiCard, Modal } from '../components/ui'
import { useLang } from '../i18n'
import { useRole } from '../roles'
import { extractPdfText } from '../utils/pdfExtractor'
import { processAndIngestDocument } from '../utils/fileIngest'
import { globalStore, useGlobalDocuments } from '../store'

const weeks = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7']

const categories = [
  { key: 'All', ar: 'الكل', count: 11440 },
  { key: 'Policies', ar: 'السياسات', count: 1180 },
  { key: 'Regulations', ar: 'الأنظمة واللوائح', count: 3120 },
  { key: 'Environmental Studies', ar: 'الدراسات البيئية', count: 1840 },
  { key: 'Legal Documents', ar: 'الوثائق القانونية', count: 1470 },
  { key: 'SOPs', ar: 'إجراءات التشغيل', count: 1080 },
  { key: 'Circulars', ar: 'التعاميم', count: 940 },
  { key: 'Technical Manuals', ar: 'الأدلة الفنية', count: 980 },
  { key: 'Historical Documents', ar: 'الوثائق التاريخية', count: 830 },
]

type Doc = {
  name: string; nameEn: string; type: string; cat: string; lang: string
  pages: number; ver: string; versions: number; status: 'indexed' | 'processing' | 'ocr'
  tags: string[]; updated: string; linked: number; pct?: number; content?: string
}

const initialDocs: Doc[] = [
  { name: 'اللائحة التنفيذية لنظام البيئة — الإصدار الرابع', nameEn: 'Executive Regulation of Environmental Law — 4th Ed.', type: 'PDF', cat: 'Regulations', lang: 'AR', pages: 214, ver: 'v4.0', versions: 4, status: 'indexed', tags: ['نظام البيئة', 'ترخيص', 'انبعاثات'], updated: '2 days ago', linked: 18 },
  { name: 'EIA Study — Red Sea Coastal Development Project', nameEn: '', type: 'PDF', cat: 'Environmental Studies', lang: 'AR/EN', pages: 612, ver: 'v1.2', versions: 2, status: 'processing', tags: ['EIA', 'Coastal', 'Marine'], updated: '3 hours ago', linked: 7, pct: 72 },
  { name: 'سياسة إدارة النفايات الخطرة', nameEn: 'Hazardous Waste Management Policy', type: 'DOCX', cat: 'Policies', lang: 'AR', pages: 48, ver: 'v2.1', versions: 5, status: 'indexed', tags: ['نفايات', 'مواد خطرة'], updated: '1 week ago', linked: 12 },
  { name: 'Air Quality Monitoring Data — Q2 2026', nameEn: '', type: 'XLSX', cat: 'Technical Manuals', lang: 'EN', pages: 12, ver: 'v1.0', versions: 1, status: 'indexed', tags: ['Air Quality', 'Monitoring'], updated: '4 days ago', linked: 5 },
  { name: 'تعميم رقم 45/2026 — تحديث اشتراطات التصاريح', nameEn: 'Circular 45/2026 — Permit Requirements Update', type: 'PDF', cat: 'Circulars', lang: 'AR', pages: 6, ver: 'v1.0', versions: 1, status: 'indexed', tags: ['تصاريح', 'تعميم'], updated: '1 day ago', linked: 9 },
  { name: 'SOP — Environmental Inspection Field Protocol', nameEn: '', type: 'DOCX', cat: 'SOPs', lang: 'EN', pages: 34, ver: 'v3.3', versions: 8, status: 'indexed', tags: ['Inspection', 'Field Work'], updated: '2 weeks ago', linked: 14 },
  { name: 'دراسة الأثر البيئي — مشروع مصفاة الجبيل', nameEn: 'EIA — Jubail Refinery Expansion', type: 'PDF', cat: 'Environmental Studies', lang: 'AR', pages: 547, ver: 'v1.0', versions: 1, status: 'ocr', tags: ['EIA', 'صناعي', 'الجبيل'], updated: '5 hours ago', linked: 3, pct: 64 },
  { name: 'الوثائق التاريخية — أرشيف قرارات 2015-2020', nameEn: 'Historical Archive — Decisions 2015-2020', type: 'PDF', cat: 'Historical Documents', lang: 'AR', pages: 1240, ver: 'v1.0', versions: 1, status: 'indexed', tags: ['أرشيف', 'قرارات'], updated: '1 month ago', linked: 31 },
]

const typeIcon = (t: string) => t === 'XLSX' ? FileSpreadsheet : t === 'DOCX' ? File : FileText
const typeColor = (t: string) => t === 'XLSX' ? 'text-emerald-600' : t === 'DOCX' ? 'text-sky-600' : 'text-rose-500'

const getTags = (tags: any, cat?: string) => {
  if (Array.isArray(tags) && tags.length > 0) return tags
  if (typeof tags === 'string' && tags.trim().length > 0) return tags.split(',').map((t) => t.trim()).filter(Boolean)
  if (cat) return [cat]
  return ['General']
}

export default function KnowledgeBase() {
  const { lang, t } = useLang()
  const { role } = useRole()
  const isAr = lang === 'ar'
  const [cat, setCat] = useState('All')
  const [docList, setDocList] = useState<Doc[]>(initialDocs)
  const globalDocs = useGlobalDocuments()
  
  const combinedDocs = useMemo(() => {
    const dbDocs: Doc[] = globalDocs.map(d => ({
      name: d.name,
      nameEn: '',
      type: 'PDF',
      cat: d.category || 'Policies',
      lang: isAr ? 'AR' : 'EN',
      pages: Math.max(1, Math.ceil((d.content?.length || 100) / 1000)),
      ver: 'v1.0',
      versions: 1,
      status: 'indexed',
      tags: d.tags || [],
      updated: 'now',
      linked: 0,
      content: d.content
    }))

    const dbNames = new Set(dbDocs.map(d => d.name))
    const uniqueLocal = docList.filter(d => !dbNames.has(d.name))
    
    return [...dbDocs, ...uniqueLocal]
  }, [globalDocs, docList, isAr])

  const filtered = cat === 'All' ? combinedDocs : combinedDocs.filter((d) => d.cat === cat)
  const canUpload = role.perms.upload

  // Pagination for Knowledge Base document list
  const [kbPage, setKbPage] = useState(1)
  const kbItemsPerPage = 6
  const totalKbPages = Math.max(1, Math.ceil(filtered.length / kbItemsPerPage))
  const paginatedDocs = useMemo(() => {
    const validPage = Math.min(kbPage, totalKbPages)
    const start = (validPage - 1) * kbItemsPerPage
    return filtered.slice(start, start + kbItemsPerPage)
  }, [filtered, kbPage, totalKbPages])

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [extractedData, setExtractedData] = useState<string | null>(null)
  const [isExtracting, setIsExtracting] = useState(false)
  const [extractProgress, setExtractProgress] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  
  // Viewing, Tagging & Toast State
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [viewingDoc, setViewingDoc] = useState<{ file?: File; name: string; text: string; cat: string; tags: string[] } | null>(null)
  const [taggingFile, setTaggingFile] = useState<{ file?: File; name: string; text: string } | null>(null)
  const [draftCat, setDraftCat] = useState('Policies')
  const [draftTags, setDraftTags] = useState('')

  const showToast = (msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(null), 3500)
  }

  const handleProcessFile = async (file: File) => {
    setIsExtracting(true)
    setExtractProgress(15)
    try {
      setExtractProgress(45)
      let text = ''
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        text = await extractPdfText(file)
      } else {
        text = await file.text().catch(() => '')
      }
      setExtractProgress(85)
      if (!text || text.trim().length < 5) {
        text = `[Document: ${file.name}]\nUploaded on ${new Date().toLocaleString()}`
      }
      setExtractProgress(100)
      setViewingDoc({
        file,
        name: file.name,
        text,
        cat: 'Policies',
        tags: ['new-upload']
      })
      setExtractedData(text)
    } catch (err) {
      console.error(err)
      setExtractedData('Error extracting text from document.')
    } finally {
      setIsExtracting(false)
      setExtractProgress(0)
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await handleProcessFile(file)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await handleProcessFile(e.dataTransfer.files[0])
    }
  }

  const handleSaveDocument = async () => {
    if (!taggingFile) return
    const tagsArray = draftTags.split(',').map((t) => t.trim()).filter(Boolean)
    const finalTags = tagsArray.length > 0 ? tagsArray : ['knowledge-base']
    setIsExtracting(true)
    try {
      const savePromise = (async () => {
        if (taggingFile.file) {
          await processAndIngestDocument(taggingFile.file, draftCat || 'Policies', finalTags)
        } else {
          await globalStore.addDocument({
            name: taggingFile.name,
            content: taggingFile.text,
            category: draftCat || 'Policies',
            tags: finalTags
          })
        }
      })()
      const timerPromise = new Promise((resolve) => setTimeout(resolve, 1000))
      await Promise.all([savePromise, timerPromise])
      uploadMock(taggingFile.name, draftCat, finalTags)
      showToast(isAr ? 'تم حفظ الوثيقة وتوليد المتجهات بنجاح في قاعدة البيانات!' : 'Document & vector embeddings saved to database successfully!')
    } catch (err) {
      console.error('Failed to ingest document:', err)
    } finally {
      setIsExtracting(false)
      setTaggingFile(null)
      setDraftCat('Policies')
      setDraftTags('')
    }
  }

  const uploadMock = (uploadedName?: string, cat?: string, tags?: string[]) => {
    if (!canUpload) return
    const name = uploadedName || (isAr ? `وثيقة جديدة — ${new Date().toLocaleTimeString()}` : `New Document — ${new Date().toLocaleTimeString()}`)
    const doc: Doc = {
      name, nameEn: '', type: 'PDF', cat: cat || 'Policies', lang: 'AR', pages: 96, ver: 'v1.0',
      versions: 1, status: 'processing', tags: tags && tags.length > 0 ? tags : (isAr ? ['جديد'] : ['new']), updated: 'now', linked: 0, pct: 12,
    }
    setCat('All')
    setDocList((l) => [doc, ...l])
    setTimeout(() => setDocList((l) => l.map((d) => (d.name === name ? { ...d, pct: 58 } : d))), 1200)
    setTimeout(() => setDocList((l) => l.map((d) => (d.name === name ? { ...d, status: 'indexed', pct: undefined, linked: 2 } : d))), 2600)
  }

  return (
    <div>
      <PageHeader
        title={isAr ? 'قاعدة المعرفة المركزية' : 'Central Knowledge Base'}
        subtitle={isAr
          ? 'فهرسة تلقائية، استخراج البيانات الوصفية، إدارة الإصدارات، وربط الوثائق ذات الصلة'
          : 'Automatic indexing, metadata extraction, tagging, version management and related-document linking'}
        actions={
          <>
            <Button variant="outline" size="sm"><Filter size={14} /> {isAr ? 'تصفية' : 'Filters'}</Button>
            <Button size="sm" onClick={() => fileInputRef.current?.click()} disabled={!canUpload || isExtracting} title={canUpload ? undefined : t('requiresPermission')}>
              {isExtracting ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
              {isAr ? 'رفع وثائق' : 'Upload Documents'}
            </Button>
            <input type="file" className="hidden" ref={fileInputRef} onChange={handleFileChange} accept=".pdf,.doc,.docx,.xls,.xlsx" />
          </>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <KpiCard icon={FileText} label={isAr ? 'وثائق مفهرسة' : 'Indexed Documents'} value="11,393" accent="emerald" delta="+312" deltaUp
          trend={[10850, 10930, 11020, 11110, 11205, 11298, 11393]} trendLabels={weeks} />
        <KpiCard icon={Loader2} label={isAr ? 'قيد المعالجة' : 'Processing'} value="47" accent="amber"
          trend={[88, 76, 69, 61, 54, 49, 47]} trendLabels={weeks} />
        <KpiCard icon={Tags} label={isAr ? 'وسوم مستخرجة' : 'Extracted Tags'} value="8,204" accent="sky"
          trend={[7310, 7480, 7620, 7790, 7940, 8080, 8204]} trendLabels={weeks} />
        <KpiCard icon={Network} label={isAr ? 'روابط معرفية' : 'Knowledge Links'} value="26.1K" accent="violet" hint={isAr ? 'الرسم البياني المعرفي — مرحلة قادمة' : 'Knowledge graph — future phase'}
          trend={[21.4, 22.2, 23.0, 23.9, 24.7, 25.4, 26.1]} trendLabels={weeks} unit="K" />
      </div>

      {/* Progress Bar Banner when uploading/extracting */}
      {isExtracting && !taggingFile && (
        <div className="card p-4 mb-5 border-amber-300 bg-amber-50/60 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
            <span className="flex items-center gap-2">
              <Loader2 size={15} className="animate-spin text-amber-600" />
              {isAr ? 'جاري معالجة واستخراج بيانات الوثيقة...' : 'Processing and extracting document text...'}
            </span>
            <span>{extractProgress || 45}%</span>
          </div>
          <ProgressBar value={extractProgress || 45} tone="amber" />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Sidebar Controls */}
        <div className="space-y-4">
          <Card title={isAr ? 'رفع وثيقة جديدة' : 'Upload Document'}>
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
                isDragging ? 'border-brand-500 bg-brand-50/50' : 'border-slate-300 hover:border-brand-500/50 hover:bg-slate-50'
              }`}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadCloud size={24} className={`mx-auto mb-2 ${isDragging ? 'text-brand-600' : 'text-slate-400'}`} />
              <p className="text-xs font-medium text-slate-700 mb-1">{isAr ? 'اسحب ملف أو انقر للرفع' : 'Drag & drop or click to upload'}</p>
              <p className="text-[10px] text-slate-400">{isAr ? 'PDF, DOCX, XLSX حتى 50MB' : 'PDF, DOCX, XLSX up to 50MB'}</p>
            </div>
          </Card>

          <Card title={isAr ? 'تصفية الفئات' : 'Category Filter'}>
            <div className="space-y-1">
              {categories.map((c) => (
                <button
                  key={c.key}
                  onClick={() => { setCat(c.key); setKbPage(1); }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    cat === c.key ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{isAr ? c.ar : c.key}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${cat === c.key ? 'bg-brand-500 text-white' : 'bg-slate-200 text-slate-600'}`}>
                    {c.count}
                  </span>
                </button>
              ))}
            </div>
          </Card>
        </div>

        {/* Document list */}
        <div className="lg:col-span-3 space-y-3">
          {paginatedDocs.map((d, i) => {
            const Icon = typeIcon(d.type)
            return (
              <div 
                key={`${d.name}-${i}`} 
                className="card card-hover p-4 flex flex-wrap items-center gap-4 cursor-pointer border border-slate-200/80 shadow-xs hover:border-brand-500/40 transition-all"
                onClick={() => {
                  setViewingDoc({
                    name: d.name,
                    text: d.content || (isAr ? 'لا يوجد نص مستخرج لهذه الوثيقة (وثيقة تجريبية).' : 'No extracted text available for this document (mock document).'),
                    cat: d.cat,
                    tags: d.tags
                  })
                  setExtractedData(d.content || (isAr ? 'لا يوجد نص مستخرج لهذه الوثيقة (وثيقة تجريبية).' : 'No extracted text available for this document (mock document).'))
                }}
              >
                <div className={`p-2.5 rounded-lg bg-rose-50 border border-rose-100 ${typeColor(d.type)}`}>
                  <Icon size={20} className="text-rose-500" />
                </div>
                <div className="flex-1 min-w-[220px]">
                  <p className="text-sm font-semibold text-slate-900 leading-snug" dir="auto">{d.name}</p>
                  {d.nameEn && <p className="text-[11px] text-slate-400">{d.nameEn}</p>}
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    {getTags(d.tags, d.cat).map((tag: string) => (
                      <Badge key={tag} tone="slate">#{tag}</Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-5 text-xs text-slate-500">
                  <div className="text-center">
                    <p className="font-semibold text-slate-700">{d.pages.toLocaleString()}</p>
                    <p className="text-[10px] text-slate-400">{isAr ? 'صفحات' : 'pages'}</p>
                  </div>
                  <Badge tone="sky">{d.lang}</Badge>
                  {d.status === 'indexed' && <Badge tone="emerald"><CheckCircle2 size={11} /> {isAr ? 'مفهرس' : 'Indexed'}</Badge>}
                  {d.status === 'processing' && <Badge tone="amber"><Loader2 size={11} className="animate-spin" /> {isAr ? 'يعالج' : 'Processing'}</Badge>}
                  {d.status === 'ocr' && <Badge tone="violet"><Loader2 size={11} className="animate-spin" /> OCR</Badge>}
                </div>
                {d.status !== 'indexed' && (
                  <div className="w-full"><ProgressBar value={d.pct ?? 50} tone={d.status === 'ocr' ? 'violet' : 'amber'} /></div>
                )}
              </div>
            )
          })}

          {filtered.length > kbItemsPerPage && (
            <div className="flex items-center justify-between pt-4 mt-2 border-t border-slate-200 text-xs text-slate-500 bg-white p-3 rounded-xl border shadow-xs">
              <span>{isAr ? `صفحة ${kbPage} من ${totalKbPages}` : `Page ${kbPage} of ${totalKbPages}`}</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setKbPage((p) => Math.max(1, p - 1))}
                  disabled={kbPage === 1}
                  className="px-3 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 font-medium cursor-pointer"
                >
                  {isAr ? 'السابق' : 'Prev'}
                </button>
                <button
                  onClick={() => setKbPage((p) => Math.min(totalKbPages, p + 1))}
                  disabled={kbPage === totalKbPages}
                  className="px-3 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 font-medium cursor-pointer"
                >
                  {isAr ? 'التالي' : 'Next'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Extracted Data View Modal */}
      <Modal
        open={!!extractedData}
        onClose={() => setExtractedData(null)}
        title={isAr ? 'معاينة البيانات المستخرجة' : 'Extracted Data View'}
        subtitle={viewingDoc?.name || (isAr ? 'البيانات النصية المستخرجة من المستند المرفوع' : 'Text data extracted from the uploaded document')}
      >
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 max-h-96 overflow-y-auto whitespace-pre-wrap text-xs text-slate-700 font-mono leading-relaxed">
          {extractedData}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setExtractedData(null)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <Button onClick={() => {
            const docName = viewingDoc?.name || 'Document.pdf'
            const docText = extractedData || ''
            const fileObj = viewingDoc?.file || new window.File([docText], docName, { type: 'text/plain' })
            setTaggingFile({ file: fileObj, name: docName, text: docText })
            setExtractedData(null)
          }}>
            {isAr ? 'حفظ الوثيقة' : 'Save Document'}
          </Button>
        </div>
      </Modal>

      {/* Categorize & Tag Document Modal */}
      <Modal
        open={taggingFile !== null}
        onClose={() => setTaggingFile(null)}
        title={isAr ? 'تصنيف وإضافة وسوم للوثيقة' : 'Categorize & Tag Document'}
        subtitle={taggingFile?.name}
        maxW="max-w-md"
      >
        {isExtracting && (
          <div className="p-3 mb-3 border border-brand-300 bg-brand-50 rounded-xl space-y-2 animate-pulse">
            <div className="flex items-center justify-between text-xs font-semibold text-brand-900">
              <span className="flex items-center gap-2">
                <Loader2 size={14} className="animate-spin text-brand-600" />
                {isAr ? 'جاري الحفظ وتوليد المتجهات في قاعدة البيانات...' : 'Saving to DB & generating vectors in real-time...'}
              </span>
              <span>100%</span>
            </div>
            <ProgressBar value={100} tone="emerald" />
          </div>
        )}
        <div className="space-y-4 my-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{isAr ? 'الفئة' : 'Category'}</label>
            <select 
              value={draftCat} 
              onChange={(e) => setDraftCat(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
              dir="auto"
            >
              {categories.filter(c => c.key !== 'All').map(c => (
                <option key={c.key} value={c.key}>{isAr ? c.ar : c.key}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{isAr ? 'الوسوم (مفصولة بفاصلة)' : 'Tags (comma separated)'}</label>
            <input 
              type="text" 
              placeholder={isAr ? 'مثال: تقرير, 2026, عاجل' : 'e.g. report, 2026, urgent'}
              value={draftTags}
              onChange={(e) => setDraftTags(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
              dir="auto"
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setTaggingFile(null)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <Button onClick={handleSaveDocument}>{isAr ? 'حفظ الوثيقة' : 'Save Document'}</Button>
        </div>
      </Modal>

      {/* Success Notification Banner */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-[100000] bg-emerald-700 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold animate-bounce">
          <CheckCircle2 size={16} className="text-emerald-200" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  )
}
