/**
 * Text file decoding with encoding detection, shared by the agent-loop file
 * tools (`services/agent-loop/tools/fs.ts` -> file_read / file_map).
 *
 * Problem: `buffer.toString('utf-8')` silently mangles non-UTF-8 text files,
 * which are common on Windows (Notepad "ANSI" = cp936/GBK, Excel CSV exports,
 * legacy logs) and leaves UTF-8 BOMs in the output (breaking first-heading
 * detection and first-column CSV matching).
 *
 * Strategy: explicit encoding override wins; otherwise BOM detection, strict
 * UTF-8, a UTF-16 heuristic, then a strict fallback chain of CJK code pages
 * (gb18030 -> big5 -> shift_jis) with windows-1252 as a never-failing last
 * resort. Every candidate uses TextDecoder with `fatal: true` so invalid byte
 * sequences are rejected and the next candidate is tried - no silent mojibake.
 *
 * Platform note: the UTF-8 path (and BOM-stripped UTF-8) behaves identically
 * on macOS; the fallback chain only engages when strict UTF-8 decoding fails,
 * which is rare on macOS. No behavior regression for non-Windows files.
 * @module utils/text-decode
 */

export interface TextDecodeResult {
  text: string;
  /** Encoding the content was decoded with (WHATWG label, lowercase). */
  detected: string;
  /** True when the encoding came from a BOM (fully reliable). */
  byBom: boolean;
}

/** Decode `buffer` as `encoding`, strictly. Returns null when invalid. */
function tryDecode(buffer: Buffer, encoding: string): string | null {
  try {
    // Node's TextDecoder (full ICU) supports utf-8, gb18030, big5,
    // shift_jis, windows-1252, utf-16le/be ... `fatal: true` throws on
    // invalid bytes instead of substituting U+FFFD.
    return new TextDecoder(encoding, { fatal: true }).decode(buffer);
  } catch {
    return null;
  }
}

/**
 * Decode a text file buffer with best-effort encoding detection.
 *
 * @param buffer raw file bytes
 * @param explicitEncoding optional WHATWG label (e.g. "gbk", "gb18030",
 *   "big5", "shift_jis", "windows-1252", "utf-16le"). When provided, it is
 *   used exclusively; invalid byte sequences surface as an error naming the
 *   encoding instead of silently falling back.
 */
export function decodeTextBuffer(
  buffer: Buffer,
  explicitEncoding?: string,
): TextDecodeResult {
  // 0. Explicit override: no detection, no fallback.
  if (explicitEncoding) {
    const label = explicitEncoding.toLowerCase();
    // GBK is a subset of GB18030; TextDecoder has no "gbk" decoder in some
    // ICU builds, so map it to the superset label.
    const label2 = label === 'gbk' || label === 'cp936' ? 'gb18030' : label;
    const text = tryDecode(buffer, label2);
    if (text === null) {
      throw new Error(
        `file is not valid ${explicitEncoding}; check the actual encoding`,
      );
    }
    return { text, detected: label2, byBom: false };
  }

  // 1. BOM detection (reliable when present). The BOM is stripped from the
  //    output - it otherwise leaks into the first line and breaks heading
  //    detection, JSON parsing and first-column CSV matching.
  if (buffer.length >= 2) {
    if (buffer[0] === 0xff && buffer[1] === 0xfe) {
      const text = new TextDecoder('utf-16le').decode(buffer.subarray(2));
      return { text, detected: 'utf-16le', byBom: true };
    }
    if (buffer[0] === 0xfe && buffer[1] === 0xff) {
      const text = new TextDecoder('utf-16be').decode(buffer.subarray(2));
      return { text, detected: 'utf-16be', byBom: true };
    }
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf
  ) {
    // UTF-8 BOM: the remainder is UTF-8 by definition; strip the BOM.
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(3));
    return { text, detected: 'utf-8', byBom: true };
  }

  // 2. Strict UTF-8: the overwhelmingly common case (all modern files).
  //    NUL bytes are technically valid UTF-8 but never appear in real text
  //    files - they indicate UTF-16, so reject that decode here.
  const utf8 = tryDecode(buffer, 'utf-8');
  if (utf8 !== null && !utf8.includes('\u0000')) {
    return { text: utf8, detected: 'utf-8', byBom: false };
  }

  // 3. UTF-16 without BOM: score utf-16le and utf-16be decodes on an
  //    even-length buffer and pick the better one. Evidence required:
  //    a. Latin UTF-16 shows a 0x00 byte in (roughly) every other position;
  //    b. CJK UTF-16 has few 0x00 bytes, but the correct endianness yields a
  //       high share of real CJK characters with near-zero control chars and
  //       U+FFFD replacements, while the wrong endianness (or a non-UTF-16
  //       stream such as GBK / Shift-JIS / cp1252 decoded as UTF-16) produces
  //       unpaired surrogates (U+FFFD) and control characters in volume.
  if (buffer.length >= 4 && buffer.length % 2 === 0) {
    let zeros = 0;
    const check = Math.min(buffer.length, 512);
    for (let i = 0; i < check; i++) {
      if (buffer[i] === 0x00) zeros++;
    }
    if (zeros > check * 0.25) {
      const text = new TextDecoder('utf-16le').decode(buffer);
      return { text, detected: 'utf-16le', byBom: false };
    }
    if (buffer.length >= 64) {
      const scoreUtf16 = (label: 'utf-16le' | 'utf-16be') => {
        const text = tryDecode(buffer, label); // never fails (lossy)
        if (text === null) return -Infinity;
        let ctrl = 0;
        let fffd = 0;
        let cjk = 0;
        for (const ch of text) {
          const code = ch.codePointAt(0)!;
          if (code === 0xfffd) fffd++;
          else if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) ctrl++;
          else if (
            (code >= 0x4e00 && code <= 0x9fff) || // CJK Unified
            (code >= 0x3000 && code <= 0x30ff) || // CJK punct + kana
            (code >= 0xff00 && code <= 0xffef) || // fullwidth forms
            code >= 0xac00                        // Hangul
          ) cjk++;
        }
        const n = text.length || 1;
        if (cjk >= n * 0.3 && ctrl <= n * 0.02 && fffd <= n * 0.02) {
          return cjk / n; // quality score
        }
        return -Infinity;
      };
      const leScore = scoreUtf16('utf-16le');
      const beScore = scoreUtf16('utf-16be');
      if (leScore >= 0 && leScore >= beScore) {
        return { text: tryDecode(buffer, 'utf-16le')!, detected: 'utf-16le', byBom: false };
      }
      if (beScore >= 0) {
        return { text: tryDecode(buffer, 'utf-16be')!, detected: 'utf-16be', byBom: false };
      }
    }
  }

  const cjkCandidates: { label: string; text: string }[] = [];
  for (const candidate of ['gb18030', 'big5', 'shift_jis']) {
    const text = tryDecode(buffer, candidate);
    if (text !== null) cjkCandidates.push({ label: candidate, text });
  }
  if (cjkCandidates.length > 0) {
    const byLabel = new Map(cjkCandidates.map((c) => [c.label, c]));
    // (a) kana in the shift_jis decode -> almost certainly Japanese
    // (GBK/Big5 bytes decoded as gb18030 essentially never yield kana).
    const sjis = byLabel.get('shift_jis');
    if (sjis && /[\u3040-\u30ff]/.test(sjis.text)) {
      return { text: sjis.text, detected: 'shift_jis', byBom: false };
    }
    // (b) Big5 vs GBK trail-byte structure: GBK allows trail bytes 0x80-0xA0
    // that Big5 forbids. If present it must be GBK; otherwise prefer Big5
    // only when its decode is clearly more plausible than gb18030's.
    const gb = byLabel.get('gb18030');
    const big5 = byLabel.get('big5');
    if (gb && big5) {
      if (hasGbkOnlyTrailBytes(buffer)) {
        return { text: gb.text, detected: 'gb18030', byBom: false };
      }
      if (suspiciousRatio(big5.text) < suspiciousRatio(gb.text)) {
        return { text: big5.text, detected: 'big5', byBom: false };
      }
    }
    // (c) default: first candidate (gb18030 - the dominant case here).
    return { text: cjkCandidates[0].text, detected: cjkCandidates[0].label, byBom: false };
  }

  // 5. windows-1252: decodes every byte, guaranteed terminal fallback.
  const cp1252 = tryDecode(buffer, 'windows-1252');
  if (cp1252 !== null) {
    return { text: cp1252, detected: 'windows-1252', byBom: false };
  }

  // Unreachable in practice, kept as a non-throwing safety net using lossy
  // latin1 semantics.
  return { text: buffer.toString('latin1'), detected: 'latin1', byBom: false };
}

/**
 * True when the buffer contains byte pairs only GBK/GB18030 allows but Big5
 * forbids: a double-byte sequence whose trail byte is in 0x80-0xA0 (Big5
 * trail bytes are 0x40-0x7E or 0xA1-0xFE; lead bytes are 0x81-0xFE for both).
 */
function hasGbkOnlyTrailBytes(buffer: Buffer): boolean {
  for (let i = 0; i < buffer.length - 1; i++) {
    const lead = buffer[i];
    if (lead >= 0x81 && lead <= 0xfe) {
      const trail = buffer[i + 1];
      if (trail >= 0x80 && trail <= 0xa0) return true;
      if (trail >= 0x40) i++; // consume a complete double-byte sequence
    }
  }
  return false;
}

/**
 * Ratio of "suspicious" characters (CJK Extension blocks, compatibility
 * ideographs, private use) among CJK-ish characters. Wrong-encoding decodes
 * produce a noticeably higher share of these rare blocks.
 */
function suspiciousRatio(text: string): number {
  let suspicious = 0;
  let cjkish = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (
      (code >= 0x3400 && code <= 0x4dbf) || // CJK Ext A
      code >= 0x20000 ||                    // CJK Ext B+ / other planes
      (code >= 0xe000 && code <= 0xf8ff) || // Private use
      (code >= 0xf900 && code <= 0xfaff)    // CJK compatibility ideographs
    ) {
      suspicious++;
      cjkish++;
    } else if (
      (code >= 0x4e00 && code <= 0x9fff) || // CJK Unified
      (code >= 0x3000 && code <= 0x30ff) || // CJK punct + kana
      (code >= 0xff00 && code <= 0xffef) || // fullwidth forms
      code >= 0xac00                        // Hangul syllables
    ) {
      cjkish++;
    }
  }
  return cjkish === 0 ? 0 : suspicious / cjkish;
}
