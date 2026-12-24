/** Prepare edit prompts so image models apply intent only — not annotation metadata drawn as graphics. */
const EDIT_PROMPT_GUARD =
    'Edit the input image in place. Apply only the described visual changes to the scene. ' +
    'Do not draw or leave visible: coordinate numbers, percentages, bounding boxes, white outlines, ' +
    'rectangles, arrows, labels, captions, watermarks, or UI annotation marks.';

const ANNOTATION_LINE = /^\s*-\s*(point|rect)\s*\(/i;
const COORDS_PHRASE = /coordinates are percentages[^\n]*/gi;
const PRESET_BULLET = /^\s*-\s*edit preset "/i;

/** Strip LLM phrases that copy annotation UI / coordinates into the image-edit prompt. */
export function stripInlineAnnotationCoords(text: string): string {
    let t = String(text || '').trim();
    t = t.replace(/^edit this image:\s*/i, '');
    t = t.replace(
        /,?\s*at the annotated (?:point|region|area|location|spot)\s*\([^)]*\)\s*,?\s*/gi,
        ' ',
    );
    t = t.replace(/,?\s*at (?:the )?(?:annotated )?(?:point|region)\s*\([^)]*\d+%[^)]*\)\s*,?\s*/gi, ' ');
    t = t.replace(
        /\(\s*about\s+\d+(?:\.\d+)?%\s*from the left,\s*\d+(?:\.\d+)?%\s*from the top\s*\)\s*,?\s*/gi,
        '',
    );
    t = t.replace(/\babout\s+\d+(?:\.\d+)?%\s*from the (?:left|top|right|bottom)\b/gi, '');
    t = t.replace(/\b\d+(?:\.\d+)?%\s*from the (?:left|top|right|bottom)\b/gi, '');
    t = t.replace(/\b\d+(?:\.\d+)?%\s*of the (?:width|height)\b/gi, '');
    t = t.replace(/\b(?:annotated|annotation)\s+(?:point|region|area)\b/gi, '');
    t = t.replace(/\bthe subject there\b/gi, 'the subject');
    t = t.replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/\s+/g, ' ').trim();
    return t;
}

export function buildImageEditPromptForApi(rawPrompt: string): string {
    const lines = String(rawPrompt || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
        .filter((l) => !ANNOTATION_LINE.test(l))
        .filter((l) => !PRESET_BULLET.test(l));

    let body = lines.join(' ');
    body = body.replace(COORDS_PHRASE, '');
    body = stripInlineAnnotationCoords(body);

    if (!body) {
        body = 'Improve the image according to the user request while keeping composition and style.';
    }

    const lower = body.toLowerCase();
    if (lower.includes('do not draw') || lower.includes('bounding box')) {
        return body;
    }
    return `${EDIT_PROMPT_GUARD} ${body}`;
}
