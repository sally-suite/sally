# extract_images

Extract images from the Word document and store them into the virtual file system.

## When to use

- Document text contains placeholders like `![image1](placeholder)`. These are NOT stored files — the image content is not available until you call this tool.
- The user asks you to describe, analyze, or edit an image in the document.
- The user asks "把文档里的图片导出/提取出来" or similar.

## Parameters

- `scope` (optional):
  - `"selection"` (default): extract inline pictures in the current selection.
  - `"anchor"`: extract inline pictures in the paragraph referenced by `anchor` (e.g. `"§5"`).
  - `"all"`: extract ALL images in the document, in document order.
- `anchor` (optional): paragraph anchor like `"§5"`, required when `scope` is `"anchor"`.

## Returns

Markdown with real virtual file paths, e.g.:

```
![image1](images/1a2b3c_w_800_h_600.png)
```

These paths point to stored image files that can be read as images (vision).
If no image is found, an empty result with a hint is returned.