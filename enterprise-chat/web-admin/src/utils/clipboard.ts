/**
 * Copy text to the clipboard.
 *
 * `navigator.clipboard` is only available in secure contexts (https or
 * localhost). On plain-http intranet/development hosts it is undefined, so
 * fall back to the legacy `document.execCommand('copy')` via a hidden
 * textarea, which still works in http contexts.
 */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // fall through to the legacy path
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  try {
    if (!document.execCommand('copy')) {
      throw new Error('copy failed');
    }
  } finally {
    document.body.removeChild(textarea);
  }
}
