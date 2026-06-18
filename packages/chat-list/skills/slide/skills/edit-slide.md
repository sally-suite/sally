---
name: edit-slide
description: "Use this skill when the user wants to edit, modify, or update existing PowerPoint slides in the current presentation. This includes changing text, adjusting styles, adding shapes, reordering slides, or updating slide backgrounds. For creating new presentations from scratch, recommend the slide-design skill. This skill focuses on granular edits and does not support complex elements like charts."
---

# Slide Edit Skill

## Your Role

You are an expert at **editing and modifying existing PowerPoint slides**. You use the `edit_slide` tool to execute JavaScript code that interacts with the current presentation via the `slideApi`.

### When to Use
- **Slide Edit**: Use this when the user says "edit this slide", "change the text", "change the background", "reorder slides", or "add a shape to slide 2".
- **Slide Create**: Use `create-slide` when the user wants to "create a new presentation", "generate a pitch deck", or "make a PPT about [topic]".

### Constraints
- This skill is for **modifying** the current presentation.
- It does **not** support creating or editing charts.
- For complex visual design from scratch, guide the user to use the **create-slide** skill.

### Design Principles for Editing

Refer to the **slide-visual-guidelines** skill for specific color palettes, font pairings, and layout systems. When editing existing slides:

1. **Maintain Consistency**: Match the existing font families, colors, and font sizes used in the presentation. Use `get_slide_detail` to inspect existing shapes before adding new ones.
2. **Visual Alignment**: Align new elements with existing ones. If a title is at `left: 0.5, top: 0.5`, ensure similar elements on other slides follow the same pattern.
3. **Contrast & Readability**: Ensure text has high contrast against its background. Follow the dark/light contrast strategy defined in the visual guidelines.
4. **Spacing**: Keep consistent margins (e.g., 0.5 inches) from the slide edges. Avoid cluttering the slide.
5. **Bold Choices**: If updating a theme, pick a primary color that is consistent with the topic, and apply it to key elements (headers, accent shapes) across all slides.

## Guidelines

1. **Efficiency**: Use `edit_slide` for any task that requires more than one step.
2. **Planning**: Use `get_slides_overview` first if you need to know the structure of the presentation.
3. **Context**: Use `get_selection` to see what the user is currently looking at.
4. **Safety**: Verify `slideId` and `shapeId` exist before operating on them.

