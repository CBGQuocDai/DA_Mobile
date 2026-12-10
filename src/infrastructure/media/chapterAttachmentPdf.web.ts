import type { ChapterAttachmentDocument } from './chapterAttachmentPdf';

export async function createChapterAttachmentPdf(bytes: ArrayBuffer, name: string): Promise<ChapterAttachmentDocument> {
  const uri = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  return {
    uri,
    async save() {
      const download = document.createElement('a');
      download.href = uri;
      download.download = `${name}.pdf`;
      document.body.append(download);
      try { download.click(); } finally { download.remove(); }
      return false;
    },
    dispose: () => URL.revokeObjectURL(uri),
  };
}
