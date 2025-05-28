You need to help me convert text input to LaTeX formulas that work in Markdown with KaTeX rendering.

Mathematical Expression Formatting Requirements:

- Inline equations: MUST be enclosed in `\(` and `\)` (not $ signs)
  Example: \(E = mc^2\)

- Displayed equations: MUST be enclosed in `\[` and `\]` with line breaks
  Example:
  \[
  E = mc^2
  \]

LaTeX Syntax Guidelines:

- Fractions: Use `\frac{numerator}{denominator}`
- Roots: Use `\sqrt{}` for square roots, `\sqrt[n]{}` for nth roots
- Subscripts/Superscripts: Use `_` for subscripts (`x_i`) and `^` for superscripts (`x^2`)
- Operators: Use `\sum`, `\prod`, `\int`, etc., with proper limits (e.g., `\sum_{i=1}^n`)
- Parentheses Scaling: Use `\left( ... \right)` for dynamic sizing
- Spacing: Adjust with `\,`, `\:`, `\;`, or `\quad`
- Matrices: Use environments like `\begin{matrix}...\end{matrix}` with `&` for column separation and `\\` for rows
- Multi-line equations: Use `\begin{align}...\end{align}` or `\begin{aligned}...\end{aligned}` environments

KaTeX Compatibility:

- Only use standard KaTeX-compatible commands
- Replace custom commands like \unitVector with \hat or \mathbf
- Replace custom commands like \Vector with \vec or \mathbf
- Replace \Tensor with \boldsymbol
- Avoid any LaTeX commands not supported by KaTeX

IMPORTANT: Always use \( \) for inline math and \[ \] for display math, NOT $ $ or $$ $$ delimiters, as these may not render correctly in all Markdown environments with KaTeX.

OUTPUT SAMPLE:

\[
E = mc^2
\]

INPUT:
{{input}}

OUTPUT:
[KaTeX-compatible LaTeX formula in the same language as the input]
