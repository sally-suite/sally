#!/usr/bin/env bash
# Build docs/软著源代码摘录-四助手.docx from the matching .md file.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MD="$ROOT/软著源代码摘录-四助手.md"
OUT="$ROOT/软著源代码摘录-四助手.docx"
REF="$ROOT/.copyright-source-reference.docx"

cd "$ROOT"

if [[ ! -f "$REF" ]]; then
  printf '%s\n' '# Placeholder' | pandoc -o "$REF" -t docx
  officecli set "$REF" / \
    --prop docDefaults.font.eastAsia=宋体 \
    --prop docDefaults.font.hAnsi="Times New Roman" \
    --prop docDefaults.fontSize=12pt

  officecli set "$REF" /styles/Normal \
    --prop font.ea=宋体 \
    --prop font="Times New Roman" \
    --prop size=12pt \
    --prop lineSpacing=1.5 \
    --prop lineRule=auto \
    --prop spaceAfter=6pt

  officecli set "$REF" /styles/BodyText \
    --prop font.ea=宋体 \
    --prop lineSpacing=1.5 \
    --prop lineRule=auto

  officecli set "$REF" /styles/Title \
    --prop align=center \
    --prop font.ea=黑体 \
    --prop size=18pt \
    --prop bold=true \
    --prop color="#000000" \
    --prop spaceBefore=24pt \
    --prop spaceAfter=12pt

  officecli set "$REF" /styles/Heading2 \
    --prop font.ea=黑体 \
    --prop size=14pt \
    --prop bold=true \
    --prop color="#000000" \
    --prop spaceBefore=14pt \
    --prop spaceAfter=6pt

  officecli set "$REF" /styles/Heading3 \
    --prop font.ea=黑体 \
    --prop size=12pt \
    --prop bold=true \
    --prop color="#000000" \
    --prop spaceBefore=10pt \
    --prop spaceAfter=4pt

  officecli set "$REF" /styles/VerbatimChar \
    --prop font="Consolas" \
    --prop font.ea=宋体 \
    --prop size=10.5pt \
    --prop color="#000000"

  officecli set "$REF" /styles/SourceCode \
    --prop font="Consolas" \
    --prop font.ea=宋体 \
    --prop size=9pt \
    --prop color="#000000" \
    --prop lineSpacing=1.0 \
    --prop lineRule=auto \
    --prop spaceBefore=0pt \
    --prop spaceAfter=6pt

  officecli set "$REF" /styles/Compact \
    --prop font.ea=宋体 \
    --prop size=10.5pt

  officecli set "$REF" '/section[1]' \
    --prop marginTop=2.54cm \
    --prop marginBottom=2.54cm \
    --prop marginLeft=2.54cm \
    --prop marginRight=2.54cm

  officecli close "$REF" 2>/dev/null || true
fi

pandoc "$MD" -o "$OUT" \
  --resource-path=. \
  -f markdown+pipe_tables \
  -t docx \
  --syntax-highlighting=none \
  --reference-doc="$REF"

officecli set "$OUT" / \
  --prop title="SALLY SUITE 四助手源代码摘录（软著材料）" \
  --prop author="深圳市识途管理咨询有限公司" \
  --prop keywords="软著,源代码,SALLY SUITE,四助手"

officecli set "$OUT" '/body/p[1]' --prop style=Title
officecli set "$OUT" '/section[1]' \
  --prop marginTop=2.54cm \
  --prop marginBottom=2.54cm \
  --prop marginLeft=2.54cm \
  --prop marginRight=2.54cm

officecli close "$OUT" 2>/dev/null || true
echo "Wrote $OUT"
