/**
 * analyze_image: server-side port of the frontend analyze-image tool.
 * Reads an image file from the workspace/project directory, builds an OpenAI
 * vision message (image_url + text), and streams the analysis through the same
 * LLM transport as the agent loop (streamLlm — enterprise proxy, sally proxy,
 * or local provider). The run's LLM routing comes from RunToolContext, so a
 * desk hybrid run (local tools + remote/cloud model) reaches the cloud backend
 * just like the main loop instead of requiring a local provider config.
 * Ported from packages/chat-list/tools/common/analyze-image.
 * @module services/agent-loop/tools/analyze-image
 */

import fs from 'fs/promises';
import { registerTool } from '../registry';
import { streamLlm } from '../llm';
import { findSimilarFiles, getRunModel, isImageFile, validatePathSafe } from './fs';

/** Map a file extension to a vision-model-friendly MIME type (svg is not supported). */
function getMimeType(fileName: string): string | null {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
  };
  return map[ext] ?? null;
}

registerTool({
  definition: {
    name: 'analyze_image',
    description:
      'Analyze an image file with a vision model. Provide the file path and get a detailed description or answers to questions about the image content (charts, screenshots, scanned pages, diagrams...). Pairs well with pdf_to_image: convert PDF pages to images first, then analyze them.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'The file path of the image to analyze (e.g. /report_images/page-1.png).',
        },
        question: {
          type: 'string',
          description:
            'Optional. The specific question or requirement about the image (e.g. "What text is in this image?", "Analyze the data trends in this chart"). If not provided, a general analysis is performed.',
        },
      },
      required: ['path'],
    },
  },
  mode: 'server',
  execute: async (args, signal, _ui, ctx) => {
    const relPath = String(args.path ?? '');
    if (!relPath.trim()) return 'Error: path is required';

    let absolutePath: string;
    try {
      absolutePath = validatePathSafe(relPath);
    } catch {
      return `Error: invalid path "${relPath}"`;
    }

    const fileName = relPath.replace(/\\/g, '/').split('/').pop() || relPath;
    if (!isImageFile(fileName)) {
      return `"${fileName}" is not an image file. Supported: png, jpg, jpeg, gif, webp, bmp.`;
    }
    const mimeType = getMimeType(fileName);
    if (!mimeType) {
      return `"${fileName}" cannot be sent to a vision model directly (unsupported format, e.g. SVG). Convert it to PNG first, e.g. with a shell command or the pdf_to_image tool.`;
    }

    let stat;
    try {
      stat = await fs.stat(absolutePath);
    } catch {
      const suggestions = await findSimilarFiles(absolutePath);
      return `File not found: ${relPath}` + (suggestions ? `. Closest files: ${suggestions}` : '');
    }
    if (stat.isDirectory()) return `"${relPath}" is a directory.`;

    let base64Data: string;
    try {
      base64Data = (await fs.readFile(absolutePath)).toString('base64');
    } catch (error: any) {
      return `Failed to read image: ${relPath} (${String(error?.message ?? error)})`;
    }

    // Build the prompt: prefer explicit question, then a default detailed analysis.
    const promptText = String(args.question ?? '').trim() || 'Please analyze and describe this image in detail.';
    const messages = [
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Data}` } },
          { type: 'text', text: promptText },
        ],
      },
    ];

    const { provider, model } = getRunModel();
    let resultContent = '';
    try {
      for await (const chunk of streamLlm({
        provider,
        model,
        messages,
        tools: [],
        signal: signal as AbortSignal,
        llmBackend: ctx?.llmBackend,
        enterpriseBaseUrl: ctx?.enterpriseBaseUrl,
        enterpriseToken: ctx?.enterpriseToken,
      })) {
        const delta = chunk?.choices?.[0]?.delta;
        if (typeof delta?.content === 'string') resultContent += delta.content;
      }
    } catch (error: any) {
      return `Failed to analyze image: ${error?.message ?? error}`;
    }

    return resultContent || 'Image analysis completed.';
  },
});