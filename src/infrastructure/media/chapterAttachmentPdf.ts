import { Directory, File, Paths } from 'expo-file-system';

const PDF_TYPE = 'application/pdf';

export interface ChapterAttachmentDocument {
  uri: string;
  preview?: (title: string) => Promise<void>;
  save: () => Promise<boolean>;
  dispose: () => void;
}

export async function createChapterAttachmentPdf(bytes: ArrayBuffer, name: string): Promise<ChapterAttachmentDocument> {
  const file = new File(Paths.cache, `${name}-${Date.now()}.pdf`);
  const dispose = () => {
    try { if (file.exists) file.delete(); } catch { /* The OS can reclaim its cache. */ }
  };

  try {
    await file.write(bytes);
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    uri: file.uri,
    async preview(title) {
      if (!(await file.canPreview({ mimeType: PDF_TYPE }))) {
        throw new Error('PDF preview unavailable');
      }
      await file.preview({ title, mimeType: PDF_TYPE });
    },
    async save() {
      let destination: Directory;
      try {
        destination = await Directory.pickDirectoryAsync();
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && /CANCELLED$/.test(String(error.code))) return false;
        throw error;
      }
      await file.copy(destination);
      return true;
    },
    dispose,
  };
}
