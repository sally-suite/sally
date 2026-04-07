Replace the complete content of one or more paragraphs in the document. This tool supports both single and batch operations - simply provide an array with one or more replacements.

**IMPORTANT**:

The new_text parameter MUST contain the FULL updated content of the target paragraph, including all unmodified parts **AND ANY COMMENTS/ANNOTATIONS (using <comment> tags) that should be present in the final version**. This includes:

1. **Preserving existing annotations**: If the original paragraph contains <comment> tags, you MUST include them in new_text to preserve annotation history.
2. **Adding new annotations**: When the user requests annotations or when you are providing feedback through modifications, you MUST include appropriate <comment> tags in new_text to embed the annotations directly in the document content.
3. **Complete replacement**: This is a complete paragraph replacement, not partial text replacement. All content that should appear in the final paragraph must be in new_text.
