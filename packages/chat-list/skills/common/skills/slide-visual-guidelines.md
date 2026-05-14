---
name: slide-visual-guidelines
description: "Professional design guidelines for PowerPoint slides, including color palettes, layout systems, typography, visual elements, and spacing. Use this as a reference whenever designing or styling slide content to ensure a premium, modern aesthetic."
---

# Slide Visual Guidelines

These guidelines ensure all slides maintain a professional, premium, and consistent visual style.

## Design Philosophy

1. **Pick a bold, content-informed color palette**
   The palette should feel designed for the specific topic.
2. **Dominance over equality**
   One color should dominate (60-70% visual weight), with 1-2 supporting tones and one sharp accent.
3. **Dark/light contrast strategy**
   Use dark backgrounds for title and conclusion slides, and light backgrounds for content slides.
4. **Commit to a visual motif**
   Pick one distinctive element (e.g., rounded image frames, accent bars) and repeat it across the deck.
5. **Plan the slide flow**
   Ensure a logical progression from Title to Overview to Content to Conclusion.

## Color Palettes

| Theme | Primary | Secondary | Accent | Best For |
|-------|---------|-----------|--------|----------|
| **Midnight Executive** | `1E2761` | `CADCFC` | `FFFFFF` | Corporate, finance, consulting |
| **Forest & Moss** | `2C5F2D` | `97BC62` | `F5F5F5` | Sustainability, nature, wellness |
| **Coral Energy** | `F96167` | `F9E795` | `2F3C7E` | Startups, creative, youth brands |
| **Warm Terracotta** | `B85042` | `E7E8D1` | `A7BEAE` | Lifestyle, food, artisan |
| **Ocean Gradient** | `065A82` | `1C7293` | `21295C` | Tech, SaaS, data |
| **Charcoal Minimal** | `36454F` | `F2F2F2` | `212121` | Architecture, premium brands |
| **Teal Trust** | `028090` | `00A896` | `02C39A` | Healthcare, education, fintech |
| **Berry & Cream** | `6D2E46` | `A26769` | `ECE2D0` | Beauty, fashion, lifestyle |
| **Sage Calm** | `84B59F` | `69A297` | `50808E` | Wellness, mindfulness, B2B |
| **Cherry Bold** | `990011` | `FCF6F5` | `2F3C7E` | Food, entertainment, events |

**Application Rules:**
- **60-70%** Primary (backgrounds, major shapes)
- **20-30%** Secondary (cards, supporting blocks)
- **5-10%** Accent (CTAs, highlights, key numbers)
- **NEVER** use "#" with hex colors (causes corruption). Use `"FF0000"` instead.

## Layout System

| Slide Purpose | Recommended Layout |
|---------------|-------------------|
| **Title / Cover** | Full-bleed dark background, centered or left-aligned. Large title (40-54pt). |
| **Section Divider** | Dark background, single bold statement centered. |
| **Content Overview** | Left title + right 2x2 grid or icon list. |
| **Two-Column Compare** | 50/50 split with clear separators. |
| **Data / Stats** | Big numbers (60-100pt) with labels. |
| **Process / Timeline** | Horizontal or vertical flow with icons. |
| **Image-Heavy** | Half-bleed image panel (left or right 40-50%). |
| **Quote** | Centered large text with subtle background accent. |

**Standard Dimensions (16:9):**
- **Margins**: 0.5" minimum from all edges.
- **Gutter**: 0.3-0.5" between blocks.
- **Content safe zone**: x: 0.5–9.5, y: 0.4–5.2.

## Typography

| Header Font | Body Font | Mood |
|-------------|-----------|------|
| Arial Black | Arial | Bold, modern, tech |
| Georgia | Calibri | Elegant, editorial |
| Calibri | Calibri Light | Clean, corporate |
| Cambria | Calibri | Professional, trustworthy |
| Trebuchet MS | Calibri | Friendly, approachable |

**Type Scale:**
- **Slide title**: 36-44pt (Bold)
- **Section header**: 20-24pt (Bold)
- **Body text**: 14-16pt (Regular, Left-aligned)
- **Stat callout**: 60-100pt (Bold)

## Visual Elements

- **RECTANGLE**: Use for cards and background panels.
- **ROUNDED_RECTANGLE**: Use for buttons/badges. **ALWAYS** set `rectRadius: 0.1` or `0.05`.
- **OVAL**: Use for icon containers or accent dots.
- **ICONS**: Use **Lucide icons** for all visual highlights. **STRICTLY FORBIDDEN**: Never use Emojis (e.g., 🚀, ✅).
- **SHADOWS**: Keep subtle (opacity: 0.15, blur: 6). Use `shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.15 }`.

## Table Design

- **Background Matching**: Tables do NOT support transparent backgrounds and default to white. You **must** explicitly set the `background` in `cellStyle` to match the color of the slide or the area where the table is placed.
- **Three-Line Style**: By default, tables use a clean "three-line" professional style. Focus on text alignment and contrast rather than heavy borders.
- **Text Contrast**: Always ensure the font `color` in `cellStyle` or `cells` has high contrast with the chosen `background` color.

## Spacing & Alignment

- Maintain a consistent grid across the deck.
- Use **0.5"** minimum margins.
- Leave **20-25% whitespace** for breathing room.
- Align elements to a grid; avoid random positioning.

