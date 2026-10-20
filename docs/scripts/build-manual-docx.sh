#!/usr/bin/env bash
# Build docs/操作说明书.docx from docs/操作说明书.md (Chinese manual typography).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MD="$ROOT/操作说明书.md"
OUT="$ROOT/操作说明书.docx"
REF="$ROOT/.manual-reference.docx"
TMP="$(mktemp -t manual-pandoc.XXXXXX.docx)"

cd "$ROOT"
pandoc "$MD" -o "$TMP" --resource-path=. -f markdown+pipe_tables -t docx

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
    --prop size=22pt \
    --prop bold=true \
    --prop color="#000000" \
    --prop spaceBefore=36pt \
    --prop spaceAfter=12pt

  officecli set "$REF" /styles/FirstParagraph \
    --prop align=center \
    --prop font.ea=黑体 \
    --prop size=18pt \
    --prop bold=true \
    --prop spaceAfter=18pt

  officecli set "$REF" /styles/Heading1 \
    --prop font.ea=黑体 \
    --prop size=16pt \
    --prop bold=true \
    --prop color="#000000" \
    --prop spaceBefore=18pt \
    --prop spaceAfter=6pt

  officecli set "$REF" /styles/Heading2 \
    --prop font.ea=黑体 \
    --prop size=15pt \
    --prop bold=true \
    --prop color="#000000" \
    --prop spaceBefore=16pt \
    --prop spaceAfter=6pt

  officecli set "$REF" /styles/Heading3 \
    --prop font.ea=黑体 \
    --prop size=14pt \
    --prop bold=true \
    --prop color="#000000" \
    --prop spaceBefore=12pt \
    --prop spaceAfter=6pt

  officecli set "$REF" /styles/Caption \
    --prop align=center \
    --prop font.ea=宋体 \
    --prop size=10.5pt \
    --prop spaceBefore=3pt \
    --prop spaceAfter=9pt

  officecli set "$REF" '/section[1]' \
    --prop marginTop=2.54cm \
    --prop marginBottom=2.54cm \
    --prop marginLeft=3.17cm \
    --prop marginRight=3.17cm
fi

pandoc "$MD" -o "$OUT" --resource-path=. -f markdown+pipe_tables -t docx --reference-doc="$REF"

officecli set "$OUT" / \
  --prop title="SALLY SUITE 办公智能助手软件 V1.0 操作说明书" \
  --prop author="深圳市识途管理咨询有限公司" \
  --prop keywords="SALLY SUITE,操作说明书,办公智能助手"

officecli set "$OUT" '/body/p[1]' --prop style=Title
officecli set "$OUT" '/body/p[2]' --prop style=FirstParagraph
officecli set "$OUT" '/section[1]' \
  --prop marginTop=2.54cm \
  --prop marginBottom=2.54cm \
  --prop marginLeft=3.17cm \
  --prop marginRight=3.17cm

officecli close "$OUT" 2>/dev/null || true
rm -f "$TMP"
echo "Wrote $OUT"
