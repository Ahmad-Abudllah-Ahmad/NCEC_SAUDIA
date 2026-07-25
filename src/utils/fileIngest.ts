import { extractPdfText } from './pdfExtractor'
import { globalStore } from '../store'

export async function processAndIngestDocument(
  file: File,
  category: string = 'General',
  tags: string[] = ['uploaded']
): Promise<{ text: string; docName: string }> {
  let text = ''

  try {
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      text = await extractPdfText(file)
    } else if (
      file.type.startsWith('text/') ||
      file.name.toLowerCase().endsWith('.txt') ||
      file.name.toLowerCase().endsWith('.csv') ||
      file.name.toLowerCase().endsWith('.md') ||
      file.name.toLowerCase().endsWith('.json')
    ) {
      text = await file.text()
    } else {
      const raw = await file.text().catch(() => '')
      text = raw.trim() || `[File Uploaded: ${file.name}]\nDocument file size: ${(file.size / 1024).toFixed(1)} KB`
    }
  } catch (err) {
    console.error('Error reading file text:', err)
    text = `[Document: ${file.name}]\nIngested on ${new Date().toLocaleString()}`
  }

  if (!text || text.trim().length < 5) {
    text = `[Document: ${file.name}]\nContent processed on ${new Date().toLocaleString()}`
  }

  // Save document to Supabase 'documents' table, chunk text, generate 768-d vector embeddings, and save to 'document_chunks'
  await globalStore.addDocument({
    name: file.name,
    content: text,
    category,
    tags,
  })

  return { text, docName: file.name }
}
