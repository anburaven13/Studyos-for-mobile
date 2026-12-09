import { apiFetch } from './apiClient';

export type ProviderInfo = {
  provider: 'openrouter' | 'nvidia' | 'groq' | 'google';
  apiKey?: string;
  model?: string;
};

export type ChatImageAttachment = {
  base64Data: string;
  mimeType: string;
  name?: string;
};

export const simulateAiResponse = async (
  prompt: string | any[],
  customSystemPrompt?: string,
  userContext?: string,
  providerInfo?: ProviderInfo,
  images?: ChatImageAttachment[]
) => {
  try {
    const body: any = { customSystemPrompt, userContext, providerInfo };
    if (typeof prompt === 'string') {
      body.prompt = prompt;
    } else {
      body.messages = prompt;
    }
    if (images && images.length > 0) {
      body.images = images;
    }

    const response = await apiFetch('/api/ai/chat', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to fetch AI response');
    }
    
    const data = await response.json();
    return data.result;
  } catch (error: any) {
    console.error('AI Service Error:', error);
    return `[Error] Failed to connect to AI: ${error.message}`;
  }
};

// @ts-ignore
import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

/**
 * Compresses and downscales an image file using an HTML Canvas to keep uploads
 * fast, within serverless payload limits, and crisp enough for handwritten OCR.
 * Returns a base64 Data URL (data:image/jpeg;base64,...).
 */
export const compressImageForOcr = async (file: File, maxDimension = 1280, quality = 0.75): Promise<string> => {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/') || typeof document === 'undefined') {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
      return;
    }

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string) || '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
      resolve(compressedDataUrl);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    };

    img.src = objectUrl;
  });
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string) || '');
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

const renderPdfPagesToJpegs = async (file: File, maxPages = 6, quality = 0.65): Promise<ChatImageAttachment[]> => {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  const numPages = Math.min(pdf.numPages, maxPages);
  const pages: ChatImageAttachment[] = [];

  for (let p = 1; p <= numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1.4 });
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    // @ts-ignore
    await page.render({ canvasContext: context!, viewport } as any).promise;
    pages.push({
      base64Data: canvas.toDataURL('image/jpeg', quality),
      mimeType: 'image/jpeg',
      name: `${file.name} (p.${p})`,
    });
  }
  return pages;
};

/**
 * Prepares images and PDFs for direct single-pass multimodal Gemini/Gemma chat with ZERO OCR round-trip.
 * Compact PDFs (<= 2.2 MB) are attached directly as application/pdf unless preferImagePages is true.
 */
export const prepareMultimodalAttachments = async (
  files: File[],
  preferImagePages = false
): Promise<ChatImageAttachment[]> => {
  const perPdfLimitBytes = files.length > 1 ? 1024 * 1024 : 2.2 * 1024 * 1024;
  const maxPdfPages = files.length > 1 ? 3 : 6;
  const results = await Promise.all(
    files.map(async (file): Promise<ChatImageAttachment[]> => {
      if (file.type === 'application/pdf') {
        if (!preferImagePages && file.size <= perPdfLimitBytes) {
          const base64Data = await readFileAsDataUrl(file);
          return [{ base64Data, mimeType: 'application/pdf', name: file.name }];
        }
        return renderPdfPagesToJpegs(file, maxPdfPages, 0.65);
      }
      const maxDim = files.length >= 2 ? 1024 : 1280;
      const quality = files.length >= 2 ? 0.70 : 0.75;
      const base64Data = await compressImageForOcr(file, maxDim, quality);
      return [{ base64Data, mimeType: 'image/jpeg', name: file.name }];
    })
  );
  return results.flat().slice(0, 8);
};

export const extractTextFromDocument = async (file: File): Promise<string> => {
  try {
    if (file.type === 'application/pdf') {
      const renderedPages = await renderPdfPagesToJpegs(file, 10, 0.55);
      let fullText = '';
      const BATCH_SIZE = 3;

      for (let i = 0; i < renderedPages.length; i += BATCH_SIZE) {
        const imagesBatch = renderedPages.slice(i, i + BATCH_SIZE);
        const response = await apiFetch('/api/ai/gemini-vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ images: imagesBatch })
        });

        if (!response.ok) {
          throw new Error('Failed to process document pages');
        }
        const data = await response.json();
        fullText += data.result + '\n\n';
      }
      return fullText.trim();
    } else {
      const base64Data = await compressImageForOcr(file);
      
      const response = await apiFetch('/api/ai/gemini-vision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ images: [{ base64Data, mimeType: 'image/jpeg' }] })
      });

      if (!response.ok) {
        throw new Error('Failed to process image');
      }
      const data = await response.json();
      return data.result;
    }
  } catch (error: any) {
    console.error('Document Extraction Error:', error);
    throw new Error(`Failed to read document: ${error.message}`);
  }
};

export const compressImagesForChat = async (files: File[]): Promise<ChatImageAttachment[]> => {
  return prepareMultimodalAttachments(files, false);
};

export const extractTextFromMultipleDocuments = async (files: File[]): Promise<string> => {
  if (!files || files.length === 0) return '';
  if (files.length === 1) return extractTextFromDocument(files[0]);

  try {
    const imageFiles = files.filter(f => f.type.startsWith('image/'));
    const pdfFiles = files.filter(f => f.type === 'application/pdf');

    const combinedParts: string[] = [];

    // If there are images, compress in parallel and send in one fast batch to Gemini Vision
    if (imageFiles.length > 0) {
      const imagesBatch = await compressImagesForChat(imageFiles);

      const response = await apiFetch('/api/ai/gemini-vision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ images: imagesBatch })
      });

      if (!response.ok) {
        throw new Error('Failed to process image batch');
      }
      const data = await response.json();
      if (data.result) {
        combinedParts.push(`[Content from ${imageFiles.length} attached image(s) (${imageFiles.map(f => f.name).join(', ')}):\n${data.result}]`);
      }
    }

    // Process any PDF documents in parallel
    if (pdfFiles.length > 0) {
      const pdfTexts = await Promise.all(pdfFiles.map(pdf => extractTextFromDocument(pdf)));
      pdfTexts.forEach((pdfText, i) => {
        if (pdfText) {
          combinedParts.push(`[Content from ${pdfFiles[i].name}:\n${pdfText}]`);
        }
      });
    }

    return combinedParts.join('\n\n');
  } catch (error: any) {
    console.error('Multiple Document Extraction Error:', error);
    throw new Error(`Failed to read documents: ${error.message}`);
  }
};

export const generateFlashcards = async (content: string, userContext?: string): Promise<{front: string, back: string}[]> => {
  try {
    const response = await apiFetch('/api/ai/flashcards', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ content, userContext })
    });

    if (!response.ok) {
      throw new Error('Failed to generate flashcards');
    }

    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error("AI Service Error during flashcard generation:", error);
    return [];
  }
};

export const extractRoutineFromData = async (rawData: string): Promise<{schedule: Record<string, any[]>} | null> => {
  try {
    const response = await apiFetch('/api/ai/extract-routine', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ rawData })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to extract routine from data');
    }

    const data = await response.json();
    return data;
  } catch (error: any) {
    console.error('AI Routine Extraction Error:', error);
    throw error;
  }
};
