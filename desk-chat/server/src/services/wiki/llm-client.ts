/**
 * llm-client.ts — LLM API Call Wrapper
 *
 * Reuses the project's existing OpenAI instance and model configuration for Wiki-scoped LLM calls.
 * Supports non-streaming calls with retry and JSON parsing.
 * Internal links use Obsidian-compatible [[page name]] format.
 */

import { getModelConfig } from '../../service/model';
import { getOpenaiInstance } from '../../service/openai';
import { buildModelOptions } from '../../llm/model-config';
import { proxyToSally, getCachedUserState } from '../../service/online-auth';
import { getEnterpriseSession } from '../../service/enterprise-auth';
import { WIKI_SYSTEM_PROMPT } from './wiki-schema';

// ─── Configuration ──────────────────────────────────────────────
const MAX_RETRIES = 3;
const MAX_TOKENS = 8192;
const MAX_PROMPT_CHARS = 80_000; // Max characters per single API call

// ─── Default provider/model (fallback, external override preferred) ──
const FALLBACK_PROVIDER = process.env.WIKI_LLM_PROVIDER || 'openai';
const FALLBACK_MODEL = process.env.WIKI_LLM_MODEL || 'gpt-4o';

// ─── Type definitions ──────────────────────────────────────────

export interface WikiOperation {
    action: 'create' | 'update' | 'upsert' | 'update_index';
    path?: string;
    title?: string;
    content?: string;
    new_entries?: string[];
    log_entry?: string;
}

export interface LintReport {
    dead_links: Array<{ file: string; broken_link: string; reason: string }>;
    orphan_pages: Array<{ file: string; last_updated: string }>;
    low_confidence: Array<{ file: string; fields: string[]; reason: string }>;
    index_inconsistencies: Array<{ issue: string }>;
    empty_fields: Array<{ file: string; fields: string[] }>;
    summary: string;
}

export interface SynthesisResult {
    operation: WikiOperation;
}

// ═══════════════════════════════════════════════════════════════
//  Core Calls
// ═══════════════════════════════════════════════════════════════

/**
 * Calls the LLM via the online Sally.bot proxy (provider === 'sally').
 * Reuses the same proxy logic as chat-proxy.ts.
 */
async function callSallyLLM(
    systemPrompt: string,
    userPrompt: string,
    model: string,
    label: string,
): Promise<string> {
    if (label) {
        console.log(`[wiki] Calling sally LLM (${label})...`);
    }

    const userState = await getCachedUserState();
    const version = userState?.version || '';
    const email = userState?.email || '';

    const requestBody = {
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
        ],
        model,
        stream: false,
        temperature: 0.3,
        max_tokens: MAX_TOKENS,
    };

    // The online /api/chat_proxy returns raw OpenAI-format JSON (not wrapped in {code, data})
    // proxyToSally returns the response body as-is (OpenAI format)
    const result = await proxyToSally('/api/chat_proxy', {
        body: requestBody,
        headers: { email, version },
    });

    // result is the OpenAI format response: { id, choices: [{ message: { content } }], ... }
    const openaiResponse = result as any;
    const content = openaiResponse?.choices?.[0]?.message?.content || '';
    return content;
}

/**
 * Non-streaming chat via the stored enterprise session (desk hybrid: chat UI
 * uses enterprise chat_proxy while wiki jobs run on the local desk server).
 */
async function callEnterpriseChatProxy(
    provider: string,
    model: string,
    systemPrompt: string,
    userPrompt: string,
    label: string,
): Promise<string> {
    const session = await getEnterpriseSession();
    if (!session?.url || !session?.token) {
        throw new Error('No enterprise session — sign in under Settings → Remote server');
    }

    const baseUrl = session.url.replace(/\/+$/, '');
    if (label) {
        console.log(`[wiki] Calling enterprise chat_proxy (${label}) at ${baseUrl}...`);
    }

    const response = await fetch(`${baseUrl}/api/chat_proxy`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
            model,
            provider,
            stream: false,
            temperature: 0.3,
            max_tokens: MAX_TOKENS,
        }),
        signal: AbortSignal.timeout(120_000),
    });

    if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`Enterprise chat_proxy ${response.status}: ${text.slice(0, 500)}`);
    }

    const result = await response.json();
    // Enterprise returns OpenAI completion JSON; desk local returns the same for non-sally.
    const content = result?.choices?.[0]?.message?.content || '';
    if (!content && result?.error?.message) {
        throw new Error(result.error.message);
    }
    if (!content) {
        throw new Error('Enterprise chat_proxy returned empty content');
    }
    return content;
}

/**
 * Calls the LLM and returns the raw text response.
 * Supports sally provider by proxying to the online Sally.bot service.
 * Otherwise reuses the project's existing model configuration and OpenAI instance.
 *
 * @param systemPrompt - System prompt
 * @param userPrompt - User prompt
 * @param label - Log label (for debugging)
 * @returns LLM response text content
 */
export async function callLLM(
    provider: string,
    model: string,
    systemPrompt: string,
    userPrompt: string,
    label = '',
): Promise<string> {
    // Use the passed provider/model, fallback to defaults
    const effectiveProvider = provider || FALLBACK_PROVIDER;
    const effectiveModel = model || FALLBACK_MODEL;

    // Length check and truncation
    const totalChars = systemPrompt.length + userPrompt.length;
    if (totalChars > MAX_PROMPT_CHARS * 4) {
        console.warn(`[wiki] Prompt is long (${totalChars} chars), auto-truncated`);
        const maxUser = MAX_PROMPT_CHARS * 4 - systemPrompt.length;
        userPrompt = userPrompt.slice(0, maxUser);
    }

    // If provider is sally, proxy to the online Sally.bot service
    if (effectiveProvider === 'sally') {
        console.log(`[wiki] Using sally proxy with model: ${effectiveModel}`);
        let lastError: Error | null = null;

        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                if (label) {
                    console.log(`[wiki] Calling sally LLM (${label})...`);
                }
                return await callSallyLLM(systemPrompt, userPrompt, effectiveModel, label);
            } catch (error: any) {
                lastError = error;
                if (attempt < MAX_RETRIES) {
                    const waitMs = Math.pow(2, attempt) * 1000;
                    console.warn(`[wiki] Sally LLM call failed (attempt ${attempt}), retrying in ${waitMs}ms: ${error.message}`);
                    await sleep(waitMs);
                }
            }
        }

        throw new Error(`Sally LLM call failed (retried ${MAX_RETRIES} times): ${lastError?.message}`);
    }

    // Get model configuration (may be absent when the UI uses enterprise LLM scope)
    const config = await getModelConfig(effectiveProvider, effectiveModel);
    console.log(`[wiki] Using provider/model: ${effectiveProvider}/${effectiveModel} (passed: ${provider}/${model})`);

    if (!config?.apiKey) {
        const session = await getEnterpriseSession();
        if (session?.url && session?.token) {
            console.log('[wiki] No local model config — forwarding to enterprise chat_proxy');
            let lastError: Error | null = null;
            for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
                try {
                    return await callEnterpriseChatProxy(
                        effectiveProvider,
                        effectiveModel,
                        systemPrompt,
                        userPrompt,
                        label,
                    );
                } catch (error: any) {
                    lastError = error;
                    if (attempt < MAX_RETRIES) {
                        const waitMs = Math.pow(2, attempt) * 1000;
                        console.warn(`[wiki] Enterprise LLM failed (attempt ${attempt}), retrying in ${waitMs}ms: ${error.message}`);
                        await sleep(waitMs);
                    }
                }
            }
            throw new Error(`Enterprise LLM call failed (retried ${MAX_RETRIES} times): ${lastError?.message}`);
        }
        throw new Error(
            `No local model configuration for ${effectiveProvider}/${effectiveModel}. `
            + 'Add the model in local settings or sign in to the remote enterprise server.',
        );
    }

    const openai = await getOpenaiInstance(config.apiKey, config.baseUrl);

    const modelOptions = buildModelOptions(effectiveProvider, effectiveModel, {
        temperature: 0.3, // Wiki scenarios need lower creativity
        max_tokens: MAX_TOKENS,
    });

    if (label) {
        console.log(`[wiki] Calling LLM (${label})...`);
    }

    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            const response = await openai.chat.completions.create({
                model: config.model,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt },
                ],
                ...modelOptions,
            } as any);

            const content = response.choices?.[0]?.message?.content || '';
            return content;
        } catch (error: any) {
            lastError = error;
            if (attempt < MAX_RETRIES) {
                const waitMs = Math.pow(2, attempt) * 1000;
                console.warn(`[wiki] LLM call failed (attempt ${attempt}), retrying in ${waitMs}ms: ${error.message}`);
                await sleep(waitMs);
            }
        }
    }

    throw new Error(`LLM call failed (retried ${MAX_RETRIES} times): ${lastError?.message}`);
}

/**
 * Parses JSON operations from an LLM response.
 * Supports multiple formats: raw JSON, ```json code blocks, leading/trailing {} extraction.
 *
 * @param response - Raw text response from the LLM
 * @returns Array of parsed operations
 */
export function parseOperations(response: string): WikiOperation[] {
    // 1. Try direct JSON parse
    try {
        const data = JSON.parse(response);
        return data.operations || [];
    } catch {
        // Continue trying
    }

    // 2. Extract ```json ... ``` code block
    const jsonBlockMatch = response.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonBlockMatch) {
        try {
            const data = JSON.parse(jsonBlockMatch[1]);
            return data.operations || [];
        } catch {
            // Continue trying
        }
    }

    // 3. Extract content between first { and last }
    const firstBrace = response.indexOf('{');
    const lastBrace = response.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1) {
        try {
            const jsonStr = response.slice(firstBrace, lastBrace + 1);
            const data = JSON.parse(jsonStr);
            return data.operations || [];
        } catch {
            // Continue trying
        }
    }

    // 4. Extract all possible JSON blocks (lenient match)
    const allJsonMatch = response.match(/```\w*\s*([\s\S]*?)\s*```/g);
    if (allJsonMatch) {
        for (const block of allJsonMatch) {
            try {
                const inner = block.replace(/```\w*\s*|\s*```/g, '');
                const data = JSON.parse(inner);
                return data.operations || [];
            } catch {
                // Continue trying
            }
        }
    }

    throw new Error('Cannot parse JSON operations from LLM response');
}

/**
 * Attempts to parse operations, and on failure automatically asks the LLM to regenerate.
 * Retries at most 1 time (to avoid infinite loops).
 *
 * @param response - Raw LLM response
 * @param provider - Provider name
 * @param model - Model name
 * @param systemPrompt - Original system prompt
 * @param originalUserPrompt - Original user prompt (for constructing repair prompt)
 * @param label - Debug label
 * @returns Parsed result, including whether it was repaired
 */
export async function parseOperationsWithRetry(
    response: string,
    provider: string,
    model: string,
    systemPrompt: string,
    originalUserPrompt: string,
    label: string,
): Promise<{ operations: WikiOperation[]; wasRepaired: boolean }> {
    let parseErr: Error | null = null;

    // First attempt
    try {
        const ops = parseOperations(response);
        return { operations: ops, wasRepaired: false };
    } catch (err: any) {
        parseErr = err;
        console.warn(`[wiki] First parse failed (${label}), requesting LLM repair: ${parseErr.message}`);
    }

    // Construct repair prompt, feeding the LLM's own erroneous output and parse error back to it
    const repairPrompt = `[REPAIR]

## Error Information

I tried to parse the JSON you returned last time, but it failed. The error is:

### Parse Error
${parseErr?.message || 'Invalid JSON format'}

### Your Last Output (with errors)
\`\`\`
${response.slice(0, 8000)}
\`\`\`

---

## Repair Requirements

1. Carefully check the JSON formatting issues in the above output (unescaped newlines in strings, trailing commas, mismatched quotes, etc.)
2. **Output only the corrected valid JSON**, without any explanation, prefix, or suffix
3. Keep the original content unchanged, only fix the formatting
4. The output JSON must pass \`JSON.parse()\`

\`\`\`json
{
  "operations": [
    {
      "action": "create",
      "path": "concepts/example.md",
      "title": "Example",
      "content": "# Example\\n\\nFull content..."
    }
  ]
}
\`\`\``;

    try {
        console.log(`[wiki] Requesting LLM to fix JSON format (${label})...`);
        const repaired = await callLLM(provider, model, systemPrompt, repairPrompt, `repair-json ${label}`);
        const ops = parseOperations(repaired);
        console.log(`[wiki] LLM repair succeeded (${label})`);
        return { operations: ops, wasRepaired: true };
    } catch (retryErr: any) {
        console.error(`[wiki] LLM repair also failed (${label}): ${retryErr.message}`);
        // Save second debug log
        throw retryErr;
    }
}

/**
 * Parses a Lint Report from an LLM response.
 */
export function parseLintReport(response: string): LintReport | null {
    try {
        const data = JSON.parse(response);
        return data.lint_report || null;
    } catch {
        const jsonBlockMatch = response.match(/```json\s*([\s\S]*?)\s*```/);
        if (jsonBlockMatch) {
            try {
                const data = JSON.parse(jsonBlockMatch[1]);
                return data.lint_report || null;
            } catch {
                // fall through
            }
        }
        const firstBrace = response.indexOf('{');
        const lastBrace = response.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1) {
            try {
                const data = JSON.parse(response.slice(firstBrace, lastBrace + 1));
                return data.lint_report || null;
            } catch {
                // fall through
            }
        }
    }
    return null;
}

// ═══════════════════════════════════════════════════════════════
//  Prompt Builders
// ═══════════════════════════════════════════════════════════════

/**
 * Builds the INGEST prompt (index-driven, no existing page content passed).
 * The LLM only needs to compare against index.md to decide which pages are new or existing.
 * The update operation will be handled in Phase 2 by updateExistingPage.
 */
export function buildIngestPrompt(
    filePath: string,
    fileName: string,
    text: string,
    indexContent: string,
    chunkIdx: number,
    totalChunks: number,
): string {
    const chunkNote = totalChunks > 1 ? ` (chunk ${chunkIdx + 1}/${totalChunks})` : '';

    return `[INGEST]

## Current Wiki Index (index.md)

${indexContent || '(index.md not yet created)'}

## File to Process${chunkNote}

**Path**: \`${filePath}\`
**File Name**: ${fileName}
**Type**: Determine based on content

**Content**:

${text}

---

## Task

Please process the above content following the INGEST instruction rules in the system prompt, and return a strict JSON operations list.

### ⚠️ Language Requirement (strictly enforced)
**Output language must match the language of the source file.** If the source file is in English → page titles, field labels, and descriptions must all be in English; if the source file is in Chinese → all in Chinese. Do not translate or switch languages.

- Compare against index.md to determine which pages are new and which are existing and need updating
- **New pages (action: "create")**: Use the corresponding template, content must be complete Markdown
- **Existing pages (action: "update")**: Only fill in path and title, leave content empty (the system will merge). List newly discovered information in new_entries or explain directly in log_entry
- **Output language must match the source file content** (English source → English output, Chinese source → Chinese output, etc.)
- Must include an update_index operation
- Keep content concise, no more than 1500 characters per page, prioritize important pages`;
}

/**
 * Builds the UPDATE prompt (1 file + 1 existing page → precise merge update).
 * After the ingest phase identifies updates, this method is called in Phase 2 for 1-to-1 merging.
 */
export function buildUpdatePrompt(
    filePath: string,
    fileName: string,
    fileText: string,
    pagePath: string,
    existingContent: string,
): string {
    // Only take the portion of file text potentially relevant to the page (first 8000 chars)
    const fileSnippet = fileText.slice(0, 8000);

    return `[UPDATE]

## Source File to Merge

**Path**: \`${filePath}\`
**File Name**: ${fileName}

**Content Snippet**:

${fileSnippet}

---

## Existing Page: ${pagePath}

${existingContent}

---

## Task

### ⚠️ Language Requirement (strictly enforced)
**Output language must match the language of the source file.** If the source file is in English → page titles, field labels, descriptions must all be in English; Chinese source → all in Chinese. Do not translate or switch languages.

Please merge new knowledge from the source file into the existing page:
1. Append \`${filePath}\` with a summary to "Source References"
2. If there are new details, add them to "Key Details"
3. If there are new relationships, add them to "Dependencies & Relations" (using [[page name]] format)
4. If there are contradictions, follow the contradiction rules (present both viewpoints side by side, lower confidence)
5. Update the "Last Updated" date
6. **Keep existing content unchanged**, only make incremental additions
7. **Output language must match the source file's language** (English source → output in English, Chinese source → output in Chinese)

Return a single JSON operation:
\`\`\`json
{
  "operations": [
    {
      "action": "update",
      "path": "${pagePath}",
      "content": "# Complete updated Markdown..."
    },
    {
      "action": "update_index",
      "new_entries": [],
      "log_entry": "YYYY-MM-DD | update | ${filePath} | Updated ${pagePath}"
    }
  ]
}
\`\`\`

Note: content must be the complete updated page content, not just the diff.
- Internal links must use [[page name]] format
- Example: \`Depends on [[AuthService]]: explains why\``;
}

/**
 * Builds the REMOVE prompt
 */
export function buildRemovePrompt(
    filePath: string,
    fileName: string,
    indexContent: string,
    allWikiPages: Record<string, string>,
): string {
    const pagesSection = Object.entries(allWikiPages)
        .map(([path, content]) => `### ${path}\n${content.slice(0, 1000)}`)
        .join('\n\n---\n');

    return `[REMOVE]

## Current Wiki Index

${indexContent || '(index.md not yet created)'}

## All Wiki Pages

${pagesSection}

---

## File to Remove

**Path**: \`${filePath}\`
**File Name**: ${fileName}

## Task

Please remove all knowledge related to the above file from the Wiki:
1. Find all pages that reference this file
2. If a page only references this file as its source → delete the page
3. If a page also references other sources → keep the page but remove this file's references
4. Update index.md
5. Append to log.md

Return a JSON operations list (may include delete and update/update_index operations).`;
}

/**
 * Builds the LINT prompt
 */
export function buildLintPrompt(
    indexContent: string,
    allPagesContent: string,
): string {
    return `[LINT]

## Current Wiki Index

${indexContent}

---

## All Wiki Pages

${allPagesContent}

---

Please check according to the LINT instruction rules in the system prompt and return a lint_report JSON.`;
}

/**
 * Builds the SYNTHESIS prompt
 */
export function buildSynthesisPrompt(
    topic: string,
    allWikiContent: string,
): string {
    return `[SYNTHESIS]

## Synthesis Topic

${topic}

---

## Current Wiki Content

${allWikiContent.slice(0, MAX_PROMPT_CHARS)}

---

Based on the wiki content above, generate a comprehensive analysis page for the topic "${topic}".
Follow the synthesis/ template in the system rules and return a single JSON operation (action: create or update).`;
}

// ─── Utility Functions ─────────────────────────────────────────

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}