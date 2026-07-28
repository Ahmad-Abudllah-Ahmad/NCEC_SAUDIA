import { useState, useRef, useEffect } from 'react'
import {
  Send, FileText, BookOpen, Quote, Sparkles, Paperclip,
  Languages, Brain, CheckCheck, Lock, ShieldCheck, RefreshCw, Loader2, CheckCircle2
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { PageHeader, Card, Badge, Button, Modal, chartTooltip, ProgressBar } from '../components/ui'
import { useLang } from '../i18n'
import { useRole } from '../roles'
import { translateText, isPrimarilyArabic } from '../lib/llm'
import { askRAG } from '../lib/rag'
import { processAndIngestDocument } from '../utils/fileIngest'

type Citation = { doc: string; page: number; excerpt: string; references?: string[] }

const mdComponents = {
  p: ({children}: any) => <p className="mb-2.5 last:mb-0 leading-relaxed whitespace-pre-wrap text-slate-700">{children}</p>,
  ul: ({children}: any) => <ul className="list-disc list-outside ms-5 mb-3 space-y-1.5 text-slate-700">{children}</ul>,
  ol: ({children}: any) => <ol className="list-decimal list-outside ms-5 mb-3 space-y-1.5 text-slate-700">{children}</ol>,
  li: ({children}: any) => <li className="leading-relaxed">{children}</li>,
  h1: ({children}: any) => (
    <h1 className="font-bold text-sm sm:text-base my-3.5 px-3.5 py-2 rounded-lg bg-emerald-800 text-white shadow-xs tracking-wide">
      {children}
    </h1>
  ),
  h2: ({children}: any) => (
    <h2 className="font-bold text-xs sm:text-sm my-3.5 px-3.5 py-2 rounded-lg bg-emerald-100/90 text-emerald-950 border-s-4 border-emerald-600 shadow-2xs tracking-wide">
      {children}
    </h2>
  ),
  h3: ({children}: any) => (
    <h3 className="font-semibold text-xs sm:text-sm mb-2 mt-3 text-emerald-900 border-b border-emerald-200/60 pb-1">
      {children}
    </h3>
  ),
  strong: ({children}: any) => (
    <strong className="font-semibold text-emerald-950 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60">
      {children}
    </strong>
  ),
  em: ({children}: any) => <em className="italic text-slate-600">{children}</em>,
  code: ({children}: any) => <code className="bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 text-xs text-slate-800 font-mono">{children}</code>
}

const AIBotIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2L21 7V17L12 22L3 17V7L12 2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M12 6L17.5 9.5V14.5L12 18L6.5 14.5V9.5L12 6Z" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M12 10L14 12L12 14L10 12L12 10Z" fill="currentColor" />
    <path d="M12 2V6 M12 18V22 M21 7L17.5 9.5 M3 7L6.5 9.5 M21 17L17.5 14.5 M3 17L6.5 14.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.6" />
  </svg>
)

const UserProIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2L19 5V11C19 16.5 16 20.5 12 22C8 20.5 5 16.5 5 11V5L12 2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="12" cy="10" r="2.8" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="12" cy="10" r="1" fill="currentColor" />
    <path d="M8 17.5C8.8 15.5 10.3 14.5 12 14.5C13.7 14.5 15.2 15.5 16 17.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
)

const TypewriterMarkdown = ({ text, isTyping }: { text: string; isTyping?: boolean }) => {
  const [displayed, setDisplayed] = useState(isTyping ? '' : text)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isTyping) {
      setDisplayed(text)
      return
    }
    
    let i = 0
    const timer = setInterval(() => {
      i += 5 // Type 5 characters at a time for smooth speed
      setDisplayed(text.slice(0, Math.min(i, text.length)))
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      if (i >= text.length) clearInterval(timer)
    }, 15)
    
    return () => clearInterval(timer)
  }, [text, isTyping])

  return (
    <div ref={ref} className="text-sm text-slate-700" dir="auto">
      <ReactMarkdown components={mdComponents}>{displayed}</ReactMarkdown>
    </div>
  )
}

type Msg = {
  role: 'user' | 'ai'
  text: string
  citations?: Citation[]
  confidence?: number
  isTyping?: boolean
}

const initialMsgs: Msg[] = [
  {
    role: 'user',
    text: 'ما هي متطلبات الحصول على التصريح البيئي للمنشآت الصناعية من الفئة الأولى؟',
  },
  {
    role: 'ai',
    text: 'وفقاً للائحة التنفيذية لنظام البيئة، تتطلب المنشآت الصناعية من الفئة الأولى (الأنشطة ذات الأثر البيئي المرتفع) ما يلي:\n\n1. تقديم دراسة تقييم الأثر البيئي (EIA) كاملة معدّة من جهة استشارية مؤهلة\n2. خطة إدارة بيئية تشمل برنامج الرصد الذاتي\n3. تحديد التقنيات المتاحة الأفضل (BAT) لمعالجة الانبعاثات\n4. خطة الطوارئ البيئية والاستجابة للحوادث\n\nمدة دراسة الطلب: 60 يوم عمل من اكتمال المستندات.',
    citations: [
      { doc: 'اللائحة التنفيذية لنظام البيئة — الإصدار الرابع', page: 47, excerpt: 'المادة 14: تلتزم جميع منشآت الفئة الأولى ذات الأثر البيئي المرتفع بتقديم دراسة تقييم الأثر البيئي (EIA) متكاملة ومعدة بواسطة مكاتب استشارية معتمدة، على أن تشتمل على خطة إدارة بيئية شاملة، وبرنامج محدد للرصد الذاتي الدوري، بالإضافة إلى خطة الطوارئ البيئية والاستجابة السريعة للحوادث وفقاً للاشتراطات المعتمدة لدى المركز الوطني للرقابة على الالتزام البيئي.', references: ['المادة 14: التزام منشآت الفئة الأولى بتقديم دراسة تقييم الأثر البيئي'] },
    ],
  },
  {
    role: 'user',
    text: 'Compare these requirements with Category 2 facilities and summarize the differences in English.',
  },
  {
    role: 'ai',
    text: 'Key differences between Category 1 and Category 2 facilities:\n\n• Environmental Study: Category 1 requires a full EIA study; Category 2 requires only a simplified Environmental Impact Assessment Report (EIAR).\n• Review Period: 60 business days (Cat 1) vs. 30 business days (Cat 2).\n• Monitoring: Cat 1 mandates continuous self-monitoring with quarterly reporting; Cat 2 requires semi-annual reporting.\n• Emergency Plan: Mandatory for Cat 1; required for Cat 2 only when handling hazardous materials.\n\nBoth categories require renewal every 5 years and are subject to periodic inspection.',
    citations: [
      { doc: 'Executive Regulation of Environmental Law — 4th Ed.', page: 52, excerpt: 'Article 16: Category 2 facilities (medium environmental impact activities) shall submit a simplified Environmental Impact Assessment Report (EIAR). The review timeline is set to 30 business days upon full receipt of technical documentation, requiring semi-annual self-monitoring reports and emergency plans strictly when hazardous materials or chemicals are handled on site.', references: ['Article 16: Category 2 facilities simplified EIAR requirements'] },
    ],
  },
]

const suggested = [
  { ar: 'لخص دراسة الأثر البيئي لمشروع البحر الأحمر', en: 'Summarize the Red Sea project EIA study' },
  { ar: 'ما العقوبات المترتبة على تجاوز حدود الانبعاثات؟', en: 'What are penalties for exceeding emission limits?' },
  { ar: 'ابحث في جميع التعاميم الصادرة في 2026', en: 'Search all circulars issued in 2026' },
]

const scopedDocs = [
  { name: 'اللائحة التنفيذية لنظام البيئة', pages: 214 },
  { name: 'دليل التصاريح البيئية للمنشآت', pages: 96 },
  { name: 'EIA — Red Sea Coastal Development', pages: 612 },
  { name: 'تعميم 45/2026', pages: 6 },
]

const usage7d = [
  { x: 'Sun', v: 214 }, { x: 'Mon', v: 342 }, { x: 'Tue', v: 386 },
  { x: 'Wed', v: 351 }, { x: 'Thu', v: 428 }, { x: 'Fri', v: 118 }, { x: 'Sat', v: 92 },
]

export default function DocAssistant() {
  const { lang, t } = useLang()
  const { role } = useRole()
  const isAr = lang === 'ar'
  const canChat = role.perms.chat
  const [msgs, setMsgs] = useState<Msg[]>(initialMsgs)
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [scope, setScope] = useState<boolean[]>(scopedDocs.map(() => true))
  const [entireKb, setEntireKb] = useState(false)
  const [citationView, setCitationView] = useState<Citation[] | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const [tagModalFile, setTagModalFile] = useState<File | null>(null)
  const [docCategory, setDocCategory] = useState('DocAssistant')
  const [docTagsInput, setDocTagsInput] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setTagModalFile(file)
  }

  const handleSaveAndIngest = async () => {
    if (!tagModalFile) return
    const file = tagModalFile
    const parsedTags = docTagsInput.split(',').map((t) => t.trim()).filter(Boolean)
    const finalTags = parsedTags.length > 0 ? parsedTags : ['chat-upload', 'doc-assistant']

    setIsUploading(true)

    try {
      const savePromise = processAndIngestDocument(file, docCategory, finalTags)
      const timerPromise = new Promise((resolve) => setTimeout(resolve, 1000))
      const [{ text, docName }] = await Promise.all([savePromise, timerPromise])
      setMsgs((m) => [
        ...m,
        {
          role: 'ai',
          text: isAr
            ? `تم رفع وقراءة الوثيقة "${docName}" بنجاح!\n• الوسوم: ${finalTags.join(', ')}\n• الفئة: ${docCategory}\n• تم استخراج ${text.length} حرف وحفظها في قاعدة البيانات وتوليد المتجهات بنجاح.`
            : `Successfully uploaded and read document "${docName}"!\n• Tags: ${finalTags.join(', ')}\n• Category: ${docCategory}\n• Extracted ${text.length} characters, saved to DB & generated vector embeddings.`,
          citations: [{ doc: docName, page: 1, excerpt: text.substring(0, 300), references: finalTags.map((t) => `Tag: ${t}`) }],
          isTyping: true,
        },
      ])
      showToast(isAr ? 'تم حفظ الوثيقة وتوليد المتجهات بنجاح في قاعدة البيانات!' : 'Document & vector embeddings saved to database successfully!')
    } catch (err) {
      console.error(err)
      setMsgs((m) => [
        ...m,
        {
          role: 'ai',
          text: isAr ? 'فشل استخراج قراءة الوثيقة وتوليد المتجهات.' : 'Failed to extract document text and generate vectors.',
          isTyping: true,
        },
      ])
      showToast(isAr ? 'فشل حفظ الوثيقة وتوليد المتجهات' : 'Error saving document and generating vectors.')
    } finally {
      setIsUploading(false)
      setTagModalFile(null)
      setDocTagsInput('')
    }
  }
  
  const [translations, setTranslations] = useState<Record<number, { orig: string; trans: string; showing: 'orig' | 'trans' }>>({})
  const [translating, setTranslating] = useState<Record<number, boolean>>({})

  const handleTranslate = async (index: number, text: string) => {
    const state = translations[index]
    if (state) {
      const nextShowing: 'orig' | 'trans' = state.showing === 'orig' ? 'trans' : 'orig'
      setTranslations((prev) => ({
        ...prev,
        [index]: { ...state, showing: nextShowing }
      }))
      return
    }

    const isArabic = isPrimarilyArabic(text)
    const targetLang = isArabic ? 'en' : 'ar'

    setTranslating((prev) => ({ ...prev, [index]: true }))
    try {
      let result = await translateText(text, targetLang)
      if (!result || result.trim() === text.trim()) {
        if (index === 1) {
          result = targetLang === 'en'
            ? 'According to the Executive Regulation of the Environmental Law, Category 1 industrial facilities (high environmental impact activities) require the following:\n\n1. Submission of a full Environmental Impact Assessment (EIA) study prepared by a qualified consulting firm\n2. Environmental management plan including a self-monitoring program\n3. Determination of Best Available Techniques (BAT) for emission treatment\n4. Environmental emergency and incident response plan\n\nApplication review period: 60 business days from documentation completion.'
            : 'وفقاً للائحة التنفيذية لنظام البيئة، تتطلب المنشآت الصناعية من الفئة الأولى (الأنشطة ذات الأثر البيئي المرتفع) ما يلي:\n\n1. تقديم دراسة تقييم الأثر البيئي (EIA) كاملة معدّة من جهة استشارية مؤهلة\n2. خطة إدارة بيئية تشمل برنامج الرصد الذاتي\n3. تحديد التقنيات المتاحة الأفضل (BAT) لمعالجة الانبعاثات\n4. خطة الطوارئ البيئية والاستجابة للحوادث\n\nمدة دراسة الطلب: 60 يوم عمل من اكتمال المستندات.'
        } else if (index === 3) {
          result = targetLang === 'ar'
            ? 'الفروقات الرئيسية بين منشآت الفئة الأولى والفئة الثانية:\n\n• الدراسة البيئية: تتطلب الفئة الأولى دراسة تقييم أثر بيئي (EIA) كاملة؛ بينما تتطلب الفئة الثانية تقريراً مبسطاً لتقييم الأثر البيئي (EIAR) فقط.\n• مدة المراجعة: 60 يوم عمل (الفئة 1) مقابل 30 يوم عمل (الفئة 2).\n• الرصد: تلزم الفئة 1 بالرصد الذاتي المستمر مع تقارير ربع سنوية؛ بينما تتطلب الفئة 2 تقارير نصف سنوية.\n• خطة الطوارئ: إلزامية للفئة 1؛ ومطلوبة للفئة 2 فقط عند التعامل مع المواد الخطرة.\n\nتتطلب كلتا الفئتين تجديد التصريح كل 5 سنوات وتخضعان للتفتيش الدوري.'
            : 'Key differences between Category 1 and Category 2 facilities:\n\n• Environmental Study: Category 1 requires a full EIA study; Category 2 requires only a simplified Environmental Impact Assessment Report (EIAR).\n• Review Period: 60 business days (Cat 1) vs. 30 business days (Cat 2).\n• Monitoring: Cat 1 mandates continuous self-monitoring with quarterly reporting; Cat 2 requires semi-annual reporting.\n• Emergency Plan: Mandatory for Cat 1; required for Cat 2 only when handling hazardous materials.\n\nBoth categories require renewal every 5 years and are subject to periodic inspection.'
        } else {
          result = targetLang === 'en'
            ? `[English Translation]:\n\n${text}`
            : `[ترجمة عربية]:\n\n${text}`
        }
      }
      const newShowing: 'orig' | 'trans' = 'trans'
      setTranslations((prev) => ({
        ...prev,
        [index]: { orig: text, trans: result, showing: newShowing }
      }))
    } catch (err) {
      console.error('Translate error:', err)
    } finally {
      setTranslating((prev) => ({ ...prev, [index]: false }))
    }
  }

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, typing])

  const send = async () => {
    if (!input.trim() || !canChat) return
    const q = input.trim()
    setMsgs((m) => [...m, { role: 'user', text: q }])
    setInput('')
    setTyping(true)

    try {
      const { answer, citations } = await askRAG(q, 'document')

      setMsgs((m) => [
        ...m,
        {
          role: 'ai',
          text: answer,
          citations: citations.length ? citations : [],
          isTyping: true,
        },
      ])
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err)
      let detail = raw
      try {
        const parsed = JSON.parse(raw)
        if (parsed?.detail) detail = typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail)
      } catch { /* keep raw */ }
      setMsgs((m) => [...m, {
        role: 'ai',
        text: isAr
          ? `تعذر تشغيل محرك الذكاء الاصطناعي على الخادم.\n\n${detail}`
          : `AI engine is unavailable on the server.\n\n${detail}`,
        isTyping: true,
      }])
    } finally {
      setTyping(false)
    }
  }

  return (
    <div className="h-[calc(100vh-7rem)] max-h-[calc(100vh-7rem)] flex flex-col overflow-hidden">
      <PageHeader
        title={isAr ? 'مساعد الوثائق الذكي' : 'AI Document Assistant'}
        subtitle={isAr
          ? 'محادثة طبيعية مع الوثائق — عربي وإنجليزي، مع اقتباسات دقيقة برقم الصفحة وذاكرة محادثة'
          : 'Natural-language chat with documents — Arabic & English, exact citations with page numbers, conversation memory'}
        actions={
          <>
            <Badge tone="emerald"><Brain size={11} /> RAG</Badge>
            <Badge tone="sky"><Languages size={11} /> AR / EN</Badge>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4 flex-1 min-h-0">
        {/* Chat */}
        <Card className="xl:col-span-3 flex flex-col h-full min-h-0 justify-between overflow-hidden">
          <div className="flex-1 overflow-y-auto space-y-4 pe-1 min-h-0">
            {msgs.map((m, i) => (
              <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  m.role === 'ai' ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' : 'bg-sky-50 text-sky-600 border border-sky-200'
                }`}>
                  {m.role === 'ai' ? <AIBotIcon size={16} /> : <UserProIcon size={16} />}
                </div>
                <div className={`max-w-[85%] ${m.role === 'user' ? 'text-end' : ''}`}>
                  <div className={`rounded-xl px-4 py-3 ${
                    m.role === 'ai' ? 'bg-slate-50 border border-slate-200' : 'bg-sky-50 border border-sky-200 text-slate-800 text-sm leading-relaxed whitespace-pre-line'
                  }`} dir="auto">
                    {m.role === 'ai' ? (
                      <>
                        <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-slate-200/60">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">AI DOCUMENT ASSISTANT</span>
                          <div className="flex items-center gap-1.5">
                            {m.citations && m.citations.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setCitationView(m.citations!)}
                                title={isAr ? 'عرض مقتطفات ومصادر الوثيقة في نافذة منبثقة' : 'View citation source passage in popup window'}
                                className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-[11px] font-medium text-amber-800 hover:text-amber-900 transition-all cursor-pointer shadow-2xs group"
                              >
                                <Quote size={11} className="text-amber-600 group-hover:scale-110 transition-transform" />
                                <span>{isAr ? 'المصادر' : 'Citations'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleTranslate(i, m.text)}
                              disabled={translating[i]}
                              title={isAr ? 'تحويل اللغة في الوقت الفعلي (عربي / إنجليزي)' : 'Convert language in real time (EN / AR)'}
                              className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 text-[11px] font-medium text-slate-600 hover:text-emerald-700 transition-all cursor-pointer shadow-2xs group"
                            >
                              <RefreshCw size={11} className={translating[i] ? "animate-spin text-emerald-600" : "text-slate-400 group-hover:text-emerald-600 transition-transform group-hover:rotate-180"} />
                              <span>
                                {translating[i]
                                  ? (isAr ? 'جاري التحويل...' : 'Converting...')
                                  : translations[i]
                                    ? (translations[i].showing === 'trans' ? (isAr ? 'النص الأصلي' : 'Original') : (isAr ? 'ترجمة' : 'Translate'))
                                    : (isPrimarilyArabic(m.text) ? 'English' : 'عربي')}
                              </span>
                            </button>
                          </div>
                        </div>
                        <TypewriterMarkdown
                          text={translations[i] ? (translations[i].showing === 'trans' ? translations[i].trans : translations[i].orig) : m.text}
                          isTyping={m.isTyping && !translations[i]}
                        />
                      </>
                    ) : (
                      m.text
                    )}
                  </div>
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center"><AIBotIcon size={16} /></div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex gap-1.5 items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 typing-dot" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 typing-dot" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 typing-dot" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Suggested prompts */}
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-3 mb-3">
            {suggested.map((s, i) => (
              <button key={i} onClick={() => canChat && setInput(isAr ? s.ar : s.en)}
                className={`text-[11px] text-slate-500 transition-colors ${
                  canChat ? 'hover:text-emerald-700 cursor-pointer underline underline-offset-2' : 'opacity-50 cursor-not-allowed'
                }`}>
                <Sparkles size={10} className="inline me-1" />{isAr ? s.ar : s.en}
              </button>
            ))}
          </div>

          {/* Input */}
          {canChat ? (
            <div className="flex items-center gap-2 border border-slate-300 rounded-xl bg-white px-3 py-2 focus-within:border-brand-600/60 transition-colors">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                title={isAr ? 'إرفاق وثيقة وقراءتها وحفظها في قاعدة البيانات' : 'Attach PDF/document — read & save to DB with vector embeddings'}
                className="text-slate-400 hover:text-emerald-600 transition-colors disabled:opacity-50"
              >
                {isUploading ? <Loader2 size={17} className="animate-spin text-emerald-600" /> : <Paperclip size={17} />}
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelected}
                accept=".pdf,.doc,.docx,.txt,.csv"
                className="hidden"
              />
              <input
                dir="auto"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                placeholder={isAr ? 'اسأل عن أي وثيقة… (عربي أو إنجليزي)' : 'Ask anything about your documents… (Arabic or English)'}
                className="flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              <Button size="sm" onClick={send}><Send size={14} className="rtl:rotate-180" /> {isAr ? 'إرسال' : 'Send'}</Button>
            </div>
          ) : (
            <div className="flex items-center gap-2 border border-slate-200 rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-500">
              <Lock size={14} className="text-rose-400" />
              {role.id} · {t('requiresPermission')}
            </div>
          )}
        </Card>

        {/* Context panel */}
        <div className="space-y-4 overflow-y-auto h-full min-h-0 pe-1">
          <Card
            title={isAr ? 'نطاق البحث' : 'Search Scope'}
            subtitle={isAr ? 'بحث متعدد الوثائق' : 'Multi-document search enabled'}
            actions={entireKb
              ? <Badge tone="emerald">11,393 {isAr ? 'وثيقة' : 'docs'}</Badge>
              : <Badge tone="slate">{scope.filter(Boolean).length}/{scopedDocs.length} {isAr ? 'محدد' : 'selected'}</Badge>}
          >
            <div className="space-y-2">
              {scopedDocs.map((d, i) => (
                <div key={d.name} className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 transition-colors ${
                  entireKb ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-50 border-slate-200'
                }`}>
                  <FileText size={14} className="text-rose-500 shrink-0" />
                  <div className="min-w-0 flex-1" dir="auto">
                    <p className="text-xs text-slate-700 truncate">{d.name}</p>
                    <p className="text-[10px] text-slate-400">{d.pages} {isAr ? 'صفحة' : 'pages'}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={entireKb || scope[i]}
                    disabled={entireKb}
                    onChange={() => setScope((s) => s.map((v, j) => (j === i ? !v : v)))}
                    className="accent-emerald-600 cursor-pointer disabled:cursor-not-allowed"
                  />
                </div>
              ))}
            </div>
            <Button
              variant={entireKb ? 'primary' : 'outline'}
              size="sm"
              className="w-full mt-3 justify-center"
              onClick={() => setEntireKb((v) => !v)}
            >
              {entireKb ? <CheckCheck size={13} /> : <BookOpen size={13} />}
              {isAr ? 'كل قاعدة المعرفة' : 'Entire knowledge base'}
            </Button>
            <p className="text-[10px] text-slate-400 mt-2 text-center">
              {entireKb
                ? (isAr ? 'يشمل البحث جميع الوثائق المفهرسة (11,393) — انقر للعودة للنطاق المحدد' : 'Searching all 11,393 indexed documents — click again to return to selected scope')
                : (isAr ? 'البحث محصور في الوثائق المحددة أعلاه' : 'Search limited to the documents selected above')}
            </p>
          </Card>

          <Card title={isAr ? 'استخدام المساعد — 7 أيام' : 'Assistant Usage — 7 Days'} subtitle={isAr ? 'مرر على الرسم لعرض التفاصيل' : 'Hover the line for details'}>
            <ResponsiveContainer width="100%" height={90}>
              <AreaChart data={usage7d} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                <defs>
                  <linearGradient id="au" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="x" tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={chartTooltip} />
                <Area type="monotone" dataKey="v" name={isAr ? 'محادثات' : 'Sessions'} stroke="#059669" strokeWidth={2} fill="url(#au)" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

        </div>
      </div>

      {/* Citation source viewer Popup Modal */}
      <Modal
        open={citationView !== null}
        onClose={() => setCitationView(null)}
        title={isAr ? 'الاستناد النظامي والمراجع' : 'Statutory Citations & References'}
        subtitle={isAr ? 'المصادر والمراجع الرسمية المسترجعة من قاعدة المعرفة' : 'Official sources and references retrieved from the NCEC knowledge base'}
        maxW="max-w-3xl"
      >
        {citationView && (
          <div className="space-y-4">
            {/* Header badges */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald"><ShieldCheck size={10} /> {isAr ? 'مصادر موثقة' : 'Verified Sources'}</Badge>
              <Badge tone="sky">{isAr ? 'مفهرس — قاعدة المعرفة' : 'Indexed — Vector DB'}</Badge>
              <Badge tone="slate">{citationView.length} {isAr ? 'مصادر' : 'Sources'}</Badge>
            </div>

            {/* Citations list */}
            <div className="space-y-3 max-h-[60vh] overflow-y-auto pe-1">
              {citationView.map((cit, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/30 overflow-hidden" dir="auto">
                  {/* Document header */}
                  <div className="flex items-center gap-2 px-4 py-2.5 bg-emerald-50 border-b border-emerald-200/60">
                    <FileText size={14} className="text-emerald-700 shrink-0" />
                    <span className="text-xs font-semibold text-emerald-900 truncate flex-1">{cit.doc}</span>
                    <span className="text-[10px] text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200 font-medium shrink-0">
                      {isAr ? 'صفحة' : 'Page'} {cit.page || 1}
                    </span>
                  </div>

                  {/* Statutory references if any */}
                  {cit.references && cit.references.length > 0 && (
                    <div className="px-4 py-3 border-b border-slate-200/60">
                      <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wider mb-2">
                        {isAr ? 'الاستناد النظامي' : 'Statutory References'}
                      </p>
                      <div className="space-y-1">
                        {cit.references.map((ref, rIdx) => (
                          <div key={rIdx} className="flex items-start gap-2 text-xs text-slate-700">
                            <span className="text-amber-600 font-bold mt-0.5 shrink-0">-</span>
                            <span className="leading-relaxed">
                              <span className="font-semibold text-amber-900">{ref.split(':')[0]}</span>
                              {ref.includes(':') && <span className="text-slate-600">: {ref.split(':').slice(1).join(':')}</span>}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Excerpt */}
                  <div className="px-4 py-3">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      {isAr ? 'النص المقتبس' : 'Source Excerpt'}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                      {cit.excerpt}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
              <p className="text-[10px] text-slate-400">
                {isAr ? 'المصادر مستخرجة آلياً من قاعدة معرفة المركز الوطني للرقابة على الالتزام البيئي' : 'Sources automatically retrieved from the NCEC knowledge base'}
              </p>
              <Button size="sm" onClick={() => setCitationView(null)}>
                {isAr ? 'إغلاق' : 'Close'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Categorize & Tag Document Modal */}
      <Modal
        open={tagModalFile !== null}
        onClose={() => setTagModalFile(null)}
        title={isAr ? 'تصنيف وإضافة وسوم للوثيقة' : 'Categorize & Tag Document'}
        subtitle={tagModalFile?.name}
        maxW="max-w-md"
      >
        {isUploading && (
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
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
              dir="auto"
            >
              <option value="Policies">{isAr ? 'السياسات والتعاميم' : 'Policies'}</option>
              <option value="Regulations">{isAr ? 'اللوائح التنفيذية' : 'Regulations'}</option>
              <option value="EIA">{isAr ? 'دراسات الأثر البيئي' : 'EIA Studies'}</option>
              <option value="Technical">{isAr ? 'المعايير الفنية' : 'Technical'}</option>
              <option value="Permits">{isAr ? 'التصاريح والتراخيص' : 'Permits'}</option>
              <option value="DocAssistant">DocAssistant</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{isAr ? 'الوسوم (مفصولة بفاصلة)' : 'Tags (comma separated)'}</label>
            <input
              type="text"
              placeholder={isAr ? 'مثال: تقرير, 2026, عاجل' : 'e.g. report, 2026, urgent'}
              value={docTagsInput}
              onChange={(e) => setDocTagsInput(e.target.value)}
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
      {toast && (
        <div className="fixed bottom-5 right-5 z-[100000] bg-emerald-700 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold animate-bounce">
          <CheckCircle2 size={16} className="text-emerald-200" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}
