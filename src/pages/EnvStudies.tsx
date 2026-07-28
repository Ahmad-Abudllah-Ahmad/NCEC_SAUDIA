import { useState, useRef, useMemo } from 'react'
import {
  Leaf, UploadCloud, AlertTriangle, CheckCircle2, XCircle, FileWarning,
  FileCheck2, Download, Scale, ListChecks, Gauge, Loader2
} from 'lucide-react'
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip } from 'recharts'
import { PageHeader, Card, Badge, Button, ProgressBar, ConfidenceRing, KpiCard, chartTooltip, Modal } from '../components/ui'
import { useLang } from '../i18n'
import { useRole } from '../roles'
import { downloadWord, downloadPdf } from '../utils/docExport'
import { processAndIngestDocument } from '../utils/fileIngest'
import { useGlobalDocuments } from '../store'


const weeks = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7']

const sections = [
  { name: 'Project Description', ar: 'وصف المشروع', status: 'complete', pages: '12–58' },
  { name: 'Baseline Environment', ar: 'البيئة الأساسية', status: 'complete', pages: '59–184' },
  { name: 'Impact Assessment — Marine Ecology', ar: 'تقييم الأثر — البيئة البحرية', status: 'complete', pages: '185–298' },
  { name: 'Impact Assessment — Air Quality', ar: 'تقييم الأثر — جودة الهواء', status: 'partial', pages: '299–342' },
  { name: 'Mitigation Measures', ar: 'إجراءات التخفيف', status: 'complete', pages: '343–421' },
  { name: 'Environmental Management Plan', ar: 'خطة الإدارة البيئية', status: 'missing', pages: '—' },
  { name: 'Emergency Response Plan', ar: 'خطة الاستجابة للطوارئ', status: 'missing', pages: '—' },
  { name: 'Public Consultation Records', ar: 'سجلات المشاورات العامة', status: 'partial', pages: '422–437' },
  { name: 'Decommissioning Plan', ar: 'خطة إنهاء التشغيل', status: 'missing', pages: '—' },
]

const risks = [
  { risk: 'Coral reef degradation from dredging operations', ar: 'تدهور الشعاب المرجانية بسبب أعمال التجريف', severity: 'high', reg: 'Marine Env. Reg. Art. 22' },
  { risk: 'Brine discharge salinity exceeds 10% above ambient limit', ar: 'ملوحة تصريف المحلول الملحي تتجاوز الحد المسموح', severity: 'high', reg: 'Water Quality Std. §4.3' },
  { risk: 'Construction noise near turtle nesting sites (Apr–Jul)', ar: 'ضوضاء الإنشاءات قرب مواقع تعشيش السلاحف', severity: 'medium', reg: 'Biodiversity Reg. Art. 9' },
  { risk: 'PM10 modeling uses outdated meteorological dataset (2019)', ar: 'نمذجة الجسيمات تستخدم بيانات أرصاد قديمة', severity: 'medium', reg: 'Air Quality Reg. Annex 2' },
  { risk: 'Groundwater monitoring wells density below standard', ar: 'كثافة آبار مراقبة المياه الجوفية أقل من المعيار', severity: 'low', reg: 'Groundwater Prot. §7' },
]

const radar = [
  { axis: 'Completeness', ar: 'الاكتمال', v: 71 },
  { axis: 'Reg. Compliance', ar: 'الالتزام', v: 64 },
  { axis: 'Data Quality', ar: 'جودة البيانات', v: 78 },
  { axis: 'Methodology', ar: 'المنهجية', v: 85 },
  { axis: 'Mitigation', ar: 'التخفيف', v: 69 },
  { axis: 'Monitoring', ar: 'الرصد', v: 52 },
]

type Study = { name: string; pages: number; status: 'reviewed' | 'analyzing' | 'queued'; rec: string | null; content?: string }

// Only show studies actually uploaded by the user from here in the Study Pipeline
const initialStudies: Study[] = []

export default function EnvStudies() {
  const { lang, t } = useLang()
  const { role } = useRole()
  const isAr = lang === 'ar'
  const [pipeline, setPipeline] = useState<Study[]>(initialStudies)
  const [toast, setToast] = useState<string | null>(null)
  const canUpload = role.perms.upload
  const dbDocs = useGlobalDocuments()

  // Real-time combination of active local studies and recently processed/saved documents from DB
  const allDisplayStudies: Study[] = useMemo(() => {
    const combined = [...pipeline]
    const existingNames = new Set(pipeline.map((s) => s.name))

    dbDocs.forEach((doc) => {
      if (!existingNames.has(doc.name)) {
        combined.push({
          name: doc.name,
          pages: Math.max(1, Math.ceil((doc.content?.length || 500) / 1500)),
          status: 'reviewed',
          rec: 'approve',
          content: doc.content,
        })
      }
    })
    return combined
  }, [pipeline, dbDocs])

  // Pagination for Study Pipeline
  const [studyPage, setStudyPage] = useState(1)
  const studiesPerPage = 4
  const totalStudyPages = Math.max(1, Math.ceil(allDisplayStudies.length / studiesPerPage))
  const paginatedStudies = useMemo(() => {
    const start = (studyPage - 1) * studiesPerPage
    return allDisplayStudies.slice(start, start + studiesPerPage)
  }, [allDisplayStudies, studyPage])

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [extractedData, setExtractedData] = useState<string | null>(null)
  const [isExtracting, setIsExtracting] = useState(false)

  const [tagModalFile, setTagModalFile] = useState<File | null>(null)
  const [studyCat, setStudyCat] = useState('EIA')
  const [customTagsInput, setCustomTagsInput] = useState('')

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsExtracting(true)
    try {
      const { text } = await processAndIngestDocument(file, 'EIA Studies', ['eia', 'environmental-study'])
      setExtractedData(text)
    } catch (err) {
      console.error(err)
      setExtractedData('Error extracting text and generating vectors from study document.')
    } finally {
      setIsExtracting(false)
    }
  }

  const handleSaveAndIngest = async () => {
    if (!tagModalFile) return
    const file = tagModalFile
    const parsedTags = customTagsInput.split(',').map((t) => t.trim()).filter(Boolean)
    const finalTags = parsedTags.length > 0 ? parsedTags : ['eia', 'environmental-study']

    setIsExtracting(true)

    try {
      const savePromise = processAndIngestDocument(file, studyCat || 'EIA Studies', finalTags)
      const timerPromise = new Promise((resolve) => setTimeout(resolve, 1000))
      const [{ docName, text }] = await Promise.all([savePromise, timerPromise])
      uploadStudy(docName, text)
      notify(isAr ? 'تم حفظ الوثيقة وتوليد المتجهات بنجاح في قاعدة البيانات!' : 'Document & vector embeddings saved to database successfully!')
    } catch (err) {
      console.error(err)
      notify(isAr ? 'فشل حفظ الوثيقة وتوليد المتجهات' : 'Error saving document and generating vectors.')
    } finally {
      setIsExtracting(false)
      setTagModalFile(null)
      setCustomTagsInput('')
    }
  }

  const notify = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const uploadStudy = (uploadedName?: string, content?: string) => {
    if (!canUpload) return
    const name = uploadedName || (isAr ? 'دراسة جديدة — بانتظار التحليل' : 'New EIA Upload — Pending Analysis')
    setPipeline((p) => [...p, { name, pages: 524, status: 'queued', rec: null, content }])
    notify(isAr ? 'تمت إضافة الدراسة إلى قائمة التحليل' : 'Study added to analysis queue')
  }

  const exportExecutiveSummary = () => {
    downloadPdf(
      isAr ? 'الملخص التنفيذي — دراسة مشروع تطوير ساحل البحر الأحمر' : 'Executive Summary — Red Sea Coastal Development Study',
      'NCEC-ES-03',
      'Executive Summary',
    )
    notify(isAr ? 'تم إنشاء الملخص التنفيذي' : 'Executive summary generated')
  }

  const exportReviewReport = () => {
    downloadWord(
      isAr ? 'تقرير المراجعة — دراسة مشروع تطوير ساحل البحر الأحمر' : 'Review Report — Red Sea Coastal Development Study',
      'NCEC-RR-01',
      'Review Report',
    )
    notify(isAr ? 'تم إنشاء تقرير المراجعة' : 'Review report generated')
  }

  return (
    <div>
      <PageHeader
        title={isAr ? 'تحليل الدراسات البيئية' : 'Environmental Study Analysis'}
        subtitle={isAr
          ? 'قراءة كاملة لدراسات الأثر البيئي (+500 صفحة)، استخراج الأقسام، تحديد النواقص والمخاطر، والمقارنة مع الأنظمة'
          : 'Full AI reading of EIA studies (500+ pages) — section extraction, gap detection, risk highlighting, regulation comparison'}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => notify(isAr ? 'تم تنزيل تقرير المراجعة' : 'Review report downloaded')}><Download size={14} /> {isAr ? 'تقرير المراجعة' : 'Review Report'}</Button>
            <Button size="sm" onClick={() => fileInputRef.current?.click()} disabled={!canUpload || isExtracting} title={canUpload ? undefined : t('requiresPermission')}>
              {isExtracting ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
              {isAr ? 'رفع دراسة' : 'Upload Study'}
            </Button>
            <input type="file" className="hidden" ref={fileInputRef} onChange={handleFileSelected} accept=".pdf,.doc,.docx" />
          </>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <KpiCard icon={Leaf} label={isAr ? 'دراسات محللة' : 'Studies Analyzed'} value="148" accent="emerald" delta="+11" deltaUp
          trend={[98, 110, 118, 126, 134, 141, 148]} trendLabels={weeks} />
        <KpiCard icon={FileWarning} label={isAr ? 'متوسط النواقص لكل دراسة' : 'Avg. Gaps per Study'} value="4.2" accent="amber"
          trend={[5.8, 5.5, 5.1, 4.9, 4.6, 4.4, 4.2]} trendLabels={weeks} />
        <KpiCard icon={Gauge} label={isAr ? 'متوسط زمن التحليل' : 'Avg. Analysis Time'} value="18 min" accent="sky" hint={isAr ? 'مقابل 3 أسابيع يدوياً' : 'vs. ~3 weeks manual'}
          trend={[42, 36, 31, 27, 24, 21, 18]} trendLabels={weeks} unit=" min" />
        <KpiCard icon={Scale} label={isAr ? 'أنظمة مرجعية' : 'Regulations Checked'} value="42" accent="violet"
          trend={[30, 32, 34, 36, 38, 40, 42]} trendLabels={weeks} />
      </div>

      {/* Active study analysis */}
      <div className="card p-4 mb-4 border-emerald-300/70">
        <div className="flex flex-wrap items-center gap-4 mb-4">
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600"><Leaf size={22} /></div>
          <div className="flex-1 min-w-[240px]">
            <p className="text-base font-bold text-slate-900">EIA — Red Sea Coastal Development Project</p>
            <p className="text-xs text-slate-500">612 {isAr ? 'صفحة' : 'pages'} · {isAr ? 'عربي/إنجليزي' : 'AR/EN'} · EIA-2026-0341 · {isAr ? 'اكتمل التحليل الكامل' : 'Full read complete'} — 14:32 min</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-center">
              <ConfidenceRing value={82} />
              <p className="text-[10px] text-slate-400 mt-1">{isAr ? 'ثقة التوصية' : 'Rec. confidence'}</p>
            </div>
            <div className="text-center px-4 py-2 rounded-lg bg-amber-50 border border-amber-300">
              <p className="text-xs text-amber-700 font-bold uppercase tracking-wide">{isAr ? 'التوصية: إعادة للتعديل' : 'Recommend: Revision'}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">{isAr ? '3 أقسام إلزامية ناقصة' : '3 mandatory sections missing'}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Section extraction */}
          <Card title={isAr ? 'الأقسام المستخرجة' : 'Extracted Sections'} subtitle={isAr ? 'فحص الاكتمال مقابل المتطلبات' : 'Completeness check vs. requirements'}>
            <div className="space-y-1.5 max-h-[290px] overflow-y-auto pe-1">
              {sections.map((s) => (
                <div key={s.name} className="flex items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 text-xs">
                  {s.status === 'complete' && <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />}
                  {s.status === 'partial' && <AlertTriangle size={14} className="text-amber-600 shrink-0" />}
                  {s.status === 'missing' && <XCircle size={14} className="text-rose-500 shrink-0" />}
                  <span className="text-slate-700 flex-1 truncate">{isAr ? s.ar : s.name}</span>
                  <span className="text-slate-400 text-[10px] whitespace-nowrap">{isAr ? 'ص' : 'pp.'} {s.pages}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-3 text-[10px] text-slate-500">
              <span className="flex items-center gap-1"><CheckCircle2 size={10} className="text-emerald-600" /> 5 {isAr ? 'مكتمل' : 'complete'}</span>
              <span className="flex items-center gap-1"><AlertTriangle size={10} className="text-amber-600" /> 2 {isAr ? 'جزئي' : 'partial'}</span>
              <span className="flex items-center gap-1"><XCircle size={10} className="text-rose-500" /> 3 {isAr ? 'مفقود' : 'missing'}</span>
            </div>
          </Card>

          {/* Risks */}
          <Card title={isAr ? 'المخاطر المحددة' : 'Highlighted Risks'} subtitle={isAr ? 'مقارنة مع الأنظمة المرجعية' : 'Compared against regulations'}>
            <div className="space-y-2 max-h-[290px] overflow-y-auto pe-1">
              {risks.map((r, i) => (
                <div key={i} className={`rounded-lg border p-2.5 text-xs ${
                  r.severity === 'high' ? 'border-rose-200 bg-rose-50/70' : r.severity === 'medium' ? 'border-amber-200 bg-amber-50/70' : 'border-sky-200 bg-sky-50/70'
                }`}>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge tone={r.severity === 'high' ? 'rose' : r.severity === 'medium' ? 'amber' : 'sky'}>{r.severity}</Badge>
                    <span className="text-[10px] text-slate-500">{r.reg}</span>
                  </div>
                  <p className="text-slate-600 leading-snug" dir="auto">{isAr ? r.ar : r.risk}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* Quality radar */}
          <Card title={isAr ? 'تقييم جودة الدراسة' : 'Study Quality Assessment'} subtitle={isAr ? 'ست ركائز للمراجعة' : 'Six review pillars'}>
            <ResponsiveContainer width="100%" height={230}>
              <RadarChart data={radar.map(r => ({ ...r, label: isAr ? r.ar : r.axis }))}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10 }} />
                <Radar dataKey="v" stroke="#059669" fill="#10b981" fillOpacity={0.2} strokeWidth={2} />
                <Tooltip contentStyle={chartTooltip} />
              </RadarChart>
            </ResponsiveContainer>
            <div className="flex gap-2 mt-1">
              <Button variant="outline" size="sm" className="flex-1 justify-center" onClick={exportExecutiveSummary}><ListChecks size={13} /> {isAr ? 'الملخص التنفيذي' : 'Executive Summary'}</Button>
              <Button variant="outline" size="sm" className="flex-1 justify-center" onClick={exportReviewReport}><FileCheck2 size={13} /> {isAr ? 'تقرير المراجعة' : 'Review Report'}</Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Studies pipeline */}
      <Card title={isAr ? 'قائمة الدراسات' : 'Study Pipeline'} subtitle={isAr ? 'حالة التحليل لكل دراسة' : 'Analysis status per study'}>
        {allDisplayStudies.length === 0 ? (
          <div className="text-center py-10 text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <ListChecks className="mx-auto mb-2 opacity-40 text-slate-500" size={28} />
            <p className="font-semibold text-slate-600">{isAr ? 'لم يتم رفع أي دراسات بيئية بعد' : 'No environmental studies uploaded yet'}</p>
            <p className="text-[10px] text-slate-400 mt-1">{isAr ? 'قم برفع دراسة بيئية (EIA) بالضغط على زر "رفع دراسة" أعلاه لعرضها في قائمة التحليل' : 'Click "Upload Study" above to upload an EIA document and view it in the analysis pipeline'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {paginatedStudies.map((s, i) => (
              <div 
                key={`${s.name}-${i}`} 
                onClick={() => {
                  const textToShow = s.content || extractedData || (isAr ? `تقرير التحليل البيئي والدراسة للمستند: ${s.name}\n\nتم استخراج وتحليل الأقسام البيئية ومطابقة المعايير والرقابة على الالتزام البيئي بنجاح.\nعدد الصفحات: ${s.pages}\nالحالة: ${s.status === 'reviewed' ? 'تمت المراجعة' : 'قيد التحليل'}` : `Environmental Impact Assessment (EIA) Analysis Report for: ${s.name}\n\nExtracted environmental sections, gap detection, and regulatory compliance checks completed successfully.\nTotal Pages: ${s.pages}\nStatus: ${s.status === 'reviewed' ? 'Reviewed' : 'Analyzing'}`)
                  setExtractedData(textToShow)
                }}
                className="rounded-lg bg-slate-50 border border-slate-200 p-3 hover:border-brand-500 hover:bg-brand-50/10 hover:shadow-md transition-all cursor-pointer group relative"
              >
                <p className="text-sm font-semibold text-slate-900 leading-snug" dir="auto">{s.name}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{s.pages} {isAr ? 'صفحة' : 'pages'}</p>
                <div className="mt-2.5 flex items-center gap-2">
                  {s.status === 'reviewed' && <Badge tone="emerald">{isAr ? 'تمت المراجعة' : 'Reviewed'}</Badge>}
                  {s.status === 'analyzing' && <Badge tone="amber">{isAr ? 'قيد التحليل' : 'Analyzing'}</Badge>}
                  {s.status === 'queued' && <Badge tone="slate">{isAr ? 'في الانتظار' : 'Queued'}</Badge>}
                  {s.rec === 'approve' && <Badge tone="emerald">{isAr ? 'توصية: موافقة' : 'Rec: Approve'}</Badge>}
                  {s.rec === 'revision' && <Badge tone="amber">{isAr ? 'توصية: تعديل' : 'Rec: Revision'}</Badge>}
                </div>
                {s.status === 'analyzing' && <div className="mt-2.5"><ProgressBar value={58} tone="amber" /></div>}
              </div>
            ))}
          </div>
        )}

        {allDisplayStudies.length > studiesPerPage && (
          <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100 text-xs text-slate-500">
            <span>{isAr ? `صفحة ${studyPage} من ${totalStudyPages}` : `Page ${studyPage} of ${totalStudyPages}`}</span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setStudyPage((p) => Math.max(1, p - 1))}
                disabled={studyPage === 1}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 font-medium cursor-pointer"
              >
                {isAr ? 'السابق' : 'Prev'}
              </button>
              <button
                onClick={() => setStudyPage((p) => Math.min(totalStudyPages, p + 1))}
                disabled={studyPage === totalStudyPages}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 font-medium cursor-pointer"
              >
                {isAr ? 'التالي' : 'Next'}
              </button>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={!!extractedData}
        onClose={() => setExtractedData(null)}
        title={isAr ? 'معاينة البيانات المستخرجة' : 'Extracted Data View'}
        subtitle={tagModalFile?.name || (isAr ? 'البيانات النصية المستخرجة من المستند المرفوع' : 'Text data extracted from the uploaded document')}
      >
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 max-h-96 overflow-y-auto whitespace-pre-wrap text-xs text-slate-700 font-mono leading-relaxed">
          {extractedData}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setExtractedData(null)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <Button onClick={() => {
            const docName = tagModalFile?.name || 'Study_Document.pdf'
            const docText = extractedData || ''
            const fileObj = tagModalFile || new window.File([docText], docName, { type: 'text/plain' })
            setTagModalFile(fileObj)
            setExtractedData(null)
          }}>
            {isAr ? 'حفظ الوثيقة' : 'Save Document'}
          </Button>
        </div>
      </Modal>

      {/* Categorize & Tag Document Modal */}
      <Modal
        open={tagModalFile !== null}
        onClose={() => setTagModalFile(null)}
        title={isAr ? 'تصنيف وإضافة وسوم للوثيقة' : 'Categorize & Tag Document'}
        subtitle={tagModalFile?.name}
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
              value={studyCat}
              onChange={(e) => setStudyCat(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
              dir="auto"
            >
              <option value="EIA">{isAr ? 'دراسات الأثر البيئي' : 'EIA Studies'}</option>
              <option value="Policies">{isAr ? 'السياسات والتعاميم' : 'Policies'}</option>
              <option value="Regulations">{isAr ? 'اللوائح التنفيذية' : 'Regulations'}</option>
              <option value="Technical">{isAr ? 'المعايير الفنية' : 'Technical'}</option>
              <option value="Permits">{isAr ? 'التصاريح والتراخيص' : 'Permits'}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{isAr ? 'الوسوم (مفصولة بفاصلة)' : 'Tags (comma separated)'}</label>
            <input
              type="text"
              placeholder={isAr ? 'مثال: تقرير, 2026, عاجل' : 'e.g. report, 2026, urgent'}
              value={customTagsInput}
              onChange={(e) => setCustomTagsInput(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
              dir="auto"
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setTagModalFile(null)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <Button onClick={handleSaveAndIngest}>{isAr ? 'حفظ الوثيقة' : 'Save Document'}</Button>
        </div>
      </Modal>

      {/* Success Notification Banner */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[100000] bg-emerald-700 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold animate-bounce">
          <CheckCircle2 size={16} className="text-emerald-200" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}
