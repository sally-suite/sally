Read Word document content in anchored Markdown format. Supports three modes: 
1) Full document (no parameters), 
2) Specific range (start_anchor='§1', end_anchor='§5'), 
3) Smart locate (around_keyword='text'). Contains paragraph anchors (e.g., [§1|Normal]) required for modification tools.

By default image placeholders (`![imageN](placeholder)`) are returned. Set `include_images=true` to extract images to the project folder and get real file paths in the content (slower, use only when image content is needed).