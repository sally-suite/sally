#!/usr/bin/env python3
"""
wiki.py — LLM Wiki 入口脚本
用法:
  python wiki.py init                        # 初始化目录结构
  python wiki.py ingest                      # 处理 raw/ 下所有新增/变更文件
  python wiki.py ingest raw/pdfs/xxx.pdf     # 只处理指定文件
  python wiki.py lint                        # 检查知识库健康状态
  python wiki.py synthesis '主题描述'         # 生成跨文档综合分析
  python wiki.py status                      # 显示统计信息
  python wiki.py export                      # 合并所有 wiki 页面输出到 stdout
"""

import os, sys, json, hashlib, re, ast
from pathlib import Path
from datetime import date

# ─── 可选依赖，缺失时给出提示而非崩溃 ───────────────────────────
try:
    import anthropic
    _HAS_ANTHROPIC = True
except ImportError:
    _HAS_ANTHROPIC = False

try:
    import pdfplumber
    _HAS_PDF = True
except ImportError:
    _HAS_PDF = False

try:
    from docx import Document as DocxDocument
    _HAS_DOCX = True
except ImportError:
    _HAS_DOCX = False

# ─── 配置 ────────────────────────────────────────────────────────
ROOT        = Path(__file__).parent
RAW_DIR     = ROOT / "raw"
WIKI_DIR    = ROOT / "wiki"
SCHEMA_FILE = ROOT / "CLAUDE.md"
PROCESSED   = RAW_DIR / ".processed"      # 哈希记录文件
CACHE_DIR   = RAW_DIR / ".cache"          # 提取后的文本缓存

MODEL       = "claude-sonnet-4-6"
MAX_CHARS   = 80_000   # 单次 API 调用的最大字符数（约 20k tokens）
CHUNK_SIZE  = 30_000   # 长文档分块大小

# 支持的代码扩展名
CODE_EXTS = {".py", ".js", ".ts", ".go", ".java", ".rs", ".cpp", ".c",
             ".sh", ".yaml", ".yml", ".toml", ".json"}

# ═══════════════════════════════════════════════════════════════════
#  1. 文本提取
# ═══════════════════════════════════════════════════════════════════

def extract_text(path: Path) -> str:
    """从各类文件提取纯文本，优先使用缓存。"""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / (path.stem + ".txt")

    # 缓存命中：文件未变更时直接读缓存
    if cache_file.exists() and cache_file.stat().st_mtime > path.stat().st_mtime:
        return cache_file.read_text(encoding="utf-8")

    ext = path.suffix.lower()
    text = ""

    if ext == ".pdf":
        text = _extract_pdf(path)
    elif ext == ".docx":
        text = _extract_docx(path)
    elif ext in {".md", ".txt", ".rst"}:
        text = path.read_text(encoding="utf-8", errors="replace")
    elif ext in CODE_EXTS:
        text = _extract_code(path)
    else:
        # 尝试作为文本读取
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except Exception:
            print(f"  ⚠️  不支持的文件类型，跳过: {path.name}")
            return ""

    cache_file.write_text(text, encoding="utf-8")
    return text


def _extract_pdf(path: Path) -> str:
    if not _HAS_PDF:
        sys.exit("❌ 缺少依赖：pip install pdfplumber")
    pages = []
    with pdfplumber.open(path) as pdf:
        for i, page in enumerate(pdf.pages):
            page_text = page.extract_text() or ""
            # 提取表格
            tables = page.extract_tables()
            for table in tables:
                rows = [" | ".join(str(c or "") for c in row) for row in table if row]
                page_text += "\n[表格]\n" + "\n".join(rows)
            if page_text.strip():
                pages.append(f"--- 第{i+1}页 ---\n{page_text}")
    text = "\n\n".join(pages)

    # 扫描件 fallback：提取内容过少时尝试 OCR
    if len(text.strip()) < 200:
        try:
            import pytesseract
            from pdf2image import convert_from_path
            print(f"  📷 内容较少，尝试 OCR...")
            images = convert_from_path(path, dpi=200)
            text = "\n\n".join(pytesseract.image_to_string(img, lang="chi_sim+eng")
                               for img in images)
        except ImportError:
            print("  ⚠️  PDF 内容过少（可能是扫描件），建议安装 pytesseract + pdf2image")

    return text


def _extract_docx(path: Path) -> str:
    if not _HAS_DOCX:
        sys.exit("❌ 缺少依赖：pip install python-docx")
    doc = DocxDocument(path)
    parts = []
    for para in doc.paragraphs:
        if para.text.strip():
            # 保留标题层级
            if para.style.name.startswith("Heading"):
                level = para.style.name.split()[-1]
                parts.append(f"{'#' * int(level)} {para.text}")
            else:
                parts.append(para.text)
    # 提取表格
    for table in doc.tables:
        rows = [" | ".join(cell.text.strip() for cell in row.cells)
                for row in table.rows]
        parts.append("[表格]\n" + "\n".join(rows))
    return "\n\n".join(parts)


def _extract_code(path: Path) -> str:
    """提取代码的结构性信息：顶部注释 + 函数/类签名 + docstring。"""
    raw = path.read_text(encoding="utf-8", errors="replace")
    lines = raw.splitlines()
    result = [f"文件路径: {path.relative_to(ROOT)}"]

    # 顶部注释（前20行）
    header = "\n".join(lines[:20])
    result.append(f"[文件头部]\n{header}")

    # Python：提取 AST 结构
    if path.suffix == ".py":
        try:
            tree = ast.parse(raw)
            sigs = []
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    args = [a.arg for a in node.args.args]
                    sig = f"def {node.name}({', '.join(args)})"
                    doc = ast.get_docstring(node)
                    sigs.append(sig + (f"\n  \"\"\"{doc[:200]}\"\"\"" if doc else ""))
                elif isinstance(node, ast.ClassDef):
                    doc = ast.get_docstring(node)
                    sigs.append(f"class {node.name}:" +
                                (f"\n  \"\"\"{doc[:200]}\"\"\"" if doc else ""))
            result.append("[函数/类签名]\n" + "\n\n".join(sigs))
        except SyntaxError:
            result.append("[注意: Python 解析失败，返回原始内容前100行]")
            result.append("\n".join(lines[:100]))
    else:
        # 非 Python：直接返回前 150 行
        result.append("[代码内容（前150行）]\n" + "\n".join(lines[:150]))

    return "\n\n".join(result)


# ═══════════════════════════════════════════════════════════════════
#  2. 哈希追踪（增量处理）
# ═══════════════════════════════════════════════════════════════════

def _load_hashes() -> dict:
    if not PROCESSED.exists():
        return {}
    return json.loads(PROCESSED.read_text(encoding="utf-8"))


def _save_hashes(hashes: dict):
    PROCESSED.write_text(json.dumps(hashes, indent=2, ensure_ascii=False),
                         encoding="utf-8")


def _file_hash(path: Path) -> str:
    h = hashlib.md5()
    h.update(path.read_bytes())
    return h.hexdigest()


def find_changed_files(target: Path | None = None) -> list[Path]:
    """返回 raw/ 下新增或内容变更的文件列表。"""
    hashes = _load_hashes()
    changed = []

    if target:
        files = [target] if target.exists() else []
    else:
        files = [p for p in RAW_DIR.rglob("*")
                 if p.is_file()
                 and not p.name.startswith(".")
                 and p.suffix.lower() not in {".processed"}]

    for f in sorted(files):
        rel = str(f.relative_to(ROOT))
        fhash = _file_hash(f)
        if hashes.get(rel) != fhash:
            changed.append(f)

    return changed


def mark_processed(path: Path):
    hashes = _load_hashes()
    hashes[str(path.relative_to(ROOT))] = _file_hash(path)
    _save_hashes(hashes)


# ═══════════════════════════════════════════════════════════════════
#  3. Claude API 调用
# ═══════════════════════════════════════════════════════════════════

def _get_client():
    if not _HAS_ANTHROPIC:
        sys.exit("❌ 缺少依赖：pip install anthropic")
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        sys.exit("❌ 未设置环境变量 ANTHROPIC_API_KEY")
    return anthropic.Anthropic(api_key=api_key)


def _load_schema() -> str:
    if not SCHEMA_FILE.exists():
        sys.exit(f"❌ 未找到 {SCHEMA_FILE}，请先运行 python wiki.py init")
    return SCHEMA_FILE.read_text(encoding="utf-8")


def _load_index() -> str:
    index_file = WIKI_DIR / "index.md"
    if not index_file.exists():
        return "（index.md 尚未创建）"
    return index_file.read_text(encoding="utf-8")


def call_claude(system: str, user: str, label: str = "") -> str:
    """调用 Claude API，返回文本响应。带重试逻辑。"""
    client = _get_client()
    if label:
        print(f"  🤖 调用 Claude ({label})...")

    # 长度检查
    total = len(system) + len(user)
    if total > MAX_CHARS * 4:  # 粗略 token 估算
        print(f"  ⚠️  内容较长 ({total} 字符)，已自动截断")
        user = user[:MAX_CHARS * 4 - len(system)]

    for attempt in range(3):
        try:
            response = client.messages.create(
                model=MODEL,
                max_tokens=8192,
                system=system,
                messages=[{"role": "user", "content": user}]
            )
            return response.content[0].text
        except Exception as e:
            if attempt < 2:
                print(f"  ⚠️  API 调用失败 (第{attempt+1}次)，重试: {e}")
            else:
                sys.exit(f"❌ API 调用失败: {e}")


def parse_operations(response: str) -> list[dict]:
    """从 Claude 响应中提取 JSON operations 列表。"""
    # 尝试直接解析
    try:
        data = json.loads(response)
        return data.get("operations", [])
    except json.JSONDecodeError:
        pass

    # 提取 ```json ... ``` 代码块
    match = re.search(r"```json\s*(.*?)\s*```", response, re.DOTALL)
    if match:
        try:
            data = json.loads(match.group(1))
            return data.get("operations", [])
        except json.JSONDecodeError:
            pass

    # 尝试找到第一个 { 到最后一个 } 的内容
    start = response.find("{")
    end = response.rfind("}")
    if start != -1 and end != -1:
        try:
            data = json.loads(response[start:end+1])
            return data.get("operations", [])
        except json.JSONDecodeError:
            pass

    print("  ⚠️  无法解析 Claude 响应为 JSON，原始内容已保存到 wiki/debug_last_response.txt")
    (WIKI_DIR / "debug_last_response.txt").write_text(response, encoding="utf-8")
    return []


# ═══════════════════════════════════════════════════════════════════
#  4. Wiki 文件写入
# ═══════════════════════════════════════════════════════════════════

def apply_operations(operations: list[dict], dry_run: bool = False):
    """执行 Claude 返回的 operations，写入/更新 wiki 文件。"""
    created, updated = 0, 0

    for op in operations:
        action = op.get("action", "")

        # ── create / update：写入 wiki 页面 ──────────────────────
        if action in ("create", "update", "upsert"):
            rel_path = op.get("path", "")
            content = op.get("content", "")
            if not rel_path or not content:
                print(f"  ⚠️  跳过无效 operation: {op}")
                continue

            dest = WIKI_DIR / rel_path
            dest.parent.mkdir(parents=True, exist_ok=True)

            exists = dest.exists()
            if not dry_run:
                dest.write_text(content, encoding="utf-8")

            if exists:
                print(f"  ✏️  更新: wiki/{rel_path}")
                updated += 1
            else:
                print(f"  ✨ 新建: wiki/{rel_path}")
                created += 1

        # ── update_index：更新 index.md 和 log.md ────────────────
        elif action == "update_index":
            new_entries = op.get("new_entries", [])
            log_entry = op.get("log_entry", "")

            if new_entries and not dry_run:
                index_file = WIKI_DIR / "index.md"
                current = index_file.read_text(encoding="utf-8") if index_file.exists() else ""
                # 追加新条目（避免重复）
                for entry in new_entries:
                    if entry.strip() not in current:
                        current += f"\n{entry.strip()}"
                index_file.write_text(current, encoding="utf-8")

            if log_entry and not dry_run:
                log_file = WIKI_DIR / "log.md"
                log_current = log_file.read_text(encoding="utf-8") if log_file.exists() else "# Wiki 操作日志\n\n| 日期 | 操作 | 来源 | 说明 |\n|------|------|------|------|\n"
                log_current += f"| {log_entry} |\n"
                log_file.write_text(log_current, encoding="utf-8")

        else:
            print(f"  ⚠️  未知 action: {action}")

    return created, updated


# ═══════════════════════════════════════════════════════════════════
#  5. 核心命令实现
# ═══════════════════════════════════════════════════════════════════

def cmd_init():
    """初始化项目目录结构。"""
    for d in ["raw/pdfs", "raw/docs", "raw/code",
              "wiki/entities", "wiki/concepts", "wiki/synthesis"]:
        (ROOT / d).mkdir(parents=True, exist_ok=True)

    index_file = WIKI_DIR / "index.md"
    if not index_file.exists():
        index_file.write_text(
            "# Wiki 索引\n\n"
            "> 由 wiki.py 自动维护，请勿手动大幅修改\n\n"
            "## Entities\n\n"
            "## Concepts\n\n"
            "## Synthesis\n",
            encoding="utf-8"
        )

    log_file = WIKI_DIR / "log.md"
    if not log_file.exists():
        log_file.write_text(
            "# Wiki 操作日志\n\n"
            "| 日期 | 操作 | 来源 | 说明 |\n"
            "|------|------|------|------|\n"
            f"| {date.today()} | init | — | 初始化 |\n",
            encoding="utf-8"
        )

    print("✅ 初始化完成，目录结构：")
    for p in sorted(ROOT.rglob("*")):
        if ".git" in str(p) or ".cache" in str(p):
            continue
        rel = p.relative_to(ROOT)
        depth = len(rel.parts) - 1
        print("  " + "  " * depth + ("📁 " if p.is_dir() else "📄 ") + p.name)


def cmd_ingest(target_path: str | None = None):
    """摄入文件，更新 Wiki。"""
    target = Path(target_path) if target_path else None
    changed = find_changed_files(target)

    if not changed:
        print("✅ 没有新增或变更的文件，Wiki 已是最新。")
        return

    print(f"📥 发现 {len(changed)} 个待处理文件")
    schema = _load_schema()

    for i, file_path in enumerate(changed, 1):
        print(f"\n[{i}/{len(changed)}] 处理: {file_path.relative_to(ROOT)}")

        # 提取文本
        text = extract_text(file_path)
        if not text.strip():
            print("  ⚠️  提取内容为空，跳过")
            continue
        print(f"  📄 提取了 {len(text)} 字符")

        # 分块处理大文件
        chunks = _split_chunks(text, CHUNK_SIZE)
        all_operations = []

        for chunk_idx, chunk in enumerate(chunks):
            if len(chunks) > 1:
                print(f"  📦 处理第 {chunk_idx+1}/{len(chunks)} 块...")

            index_content = _load_index()
            user_prompt = _build_ingest_prompt(file_path, chunk, index_content,
                                               chunk_idx, len(chunks))
            response = call_claude(
                system=schema,
                user=user_prompt,
                label=f"ingest chunk {chunk_idx+1}" if len(chunks) > 1 else "ingest"
            )
            ops = parse_operations(response)
            all_operations.extend(ops)

        created, updated = apply_operations(all_operations)
        print(f"  ✅ 完成：新建 {created} 页，更新 {updated} 页")
        mark_processed(file_path)

    print(f"\n🎉 摄入完成，共处理 {len(changed)} 个文件")


def _build_ingest_prompt(file_path: Path, text: str,
                          index: str, chunk_idx: int, total_chunks: int) -> str:
    rel = file_path.relative_to(ROOT)
    chunk_note = f"（第 {chunk_idx+1}/{total_chunks} 块）" if total_chunks > 1 else ""

    return f"""[INGEST]

## 当前 Wiki 状态（wiki/index.md）

{index}

---

## 待处理文件 {chunk_note}

**路径**: `{rel}`
**类型**: {_guess_type(file_path)}

**内容**:

{text}

---

## 任务

请按照 CLAUDE.md 中的 INGEST 指令规范处理以上内容，返回严格的 JSON operations 列表。
- 对照 wiki/index.md 判断哪些是新页面，哪些是已有页面需要更新
- 每个实体/概念必须使用对应模板
- 必须包含 update_index operation
- content 字段必须是页面的完整 Markdown 内容"""


def _guess_type(path: Path) -> str:
    ext = path.suffix.lower()
    if ext == ".pdf": return "PDF 文档"
    if ext == ".docx": return "Word 文档"
    if ext in {".md", ".rst"}: return "Markdown 文档"
    if ext in CODE_EXTS: return "代码文件"
    return "文本文件"


def _split_chunks(text: str, size: int) -> list[str]:
    if len(text) <= size:
        return [text]
    chunks = []
    # 按段落分割，尽量不截断段落
    paragraphs = text.split("\n\n")
    current = ""
    for para in paragraphs:
        if len(current) + len(para) > size and current:
            chunks.append(current)
            current = para
        else:
            current += "\n\n" + para if current else para
    if current:
        chunks.append(current)
    return chunks


def cmd_lint():
    """检查 Wiki 健康状态。"""
    schema = _load_schema()
    index_content = _load_index()

    # 读取所有 wiki 页面内容
    all_pages = {}
    for p in WIKI_DIR.rglob("*.md"):
        rel = str(p.relative_to(WIKI_DIR))
        all_pages[rel] = p.read_text(encoding="utf-8")

    user_prompt = f"""[LINT]

## 当前 Wiki 索引

{index_content}

---

## 所有 Wiki 页面

{chr(10).join(f"### {path}{chr(10)}{content[:500]}..." for path, content in all_pages.items())}

---

请按 CLAUDE.md 中的 LINT 指令规范检查并返回 lint_report JSON。"""

    response = call_claude(system=schema, user=user_prompt, label="lint")

    # 尝试解析并美化输出
    try:
        start = response.find("{")
        end = response.rfind("}")
        data = json.loads(response[start:end+1])
        report = data.get("lint_report", {})
        print("\n📋 Lint 报告")
        print("─" * 40)
        for key, items in report.items():
            if key == "summary":
                continue
            if items:
                print(f"\n⚠️  {key} ({len(items)} 项):")
                for item in items:
                    print(f"   • {item}")
            else:
                print(f"\n✅ {key}: 无问题")
        print(f"\n📌 总结: {report.get('summary', '完成')}")
    except Exception:
        print(response)


def cmd_synthesis(topic: str):
    """生成跨文档综合分析。"""
    schema = _load_schema()
    index_content = _load_index()

    # 读取所有相关页面（全量，让 Claude 自己判断相关性）
    all_wiki = ""
    for p in sorted(WIKI_DIR.rglob("*.md")):
        if p.name in ("index.md", "log.md"):
            continue
        all_wiki += f"\n\n### {p.relative_to(WIKI_DIR)}\n{p.read_text(encoding='utf-8')}"

    user_prompt = f"""[SYNTHESIS]

## 综合主题

{topic}

---

## 当前 Wiki 内容

{all_wiki[:MAX_CHARS]}

---

请基于以上 wiki 内容，为主题「{topic}」生成综合分析页面。
按 CLAUDE.md 的 synthesis/ 模板输出，返回单个 JSON operation（action: create 或 update）。"""

    response = call_claude(system=schema, user=user_prompt, label="synthesis")
    ops = parse_operations(response)
    created, updated = apply_operations(ops)
    print(f"✅ 综合分析完成：新建 {created} 页，更新 {updated} 页")


def cmd_status():
    """显示 Wiki 统计信息。"""
    entities = list((WIKI_DIR / "entities").rglob("*.md")) if (WIKI_DIR / "entities").exists() else []
    concepts = list((WIKI_DIR / "concepts").rglob("*.md")) if (WIKI_DIR / "concepts").exists() else []
    synthesis = list((WIKI_DIR / "synthesis").rglob("*.md")) if (WIKI_DIR / "synthesis").exists() else []
    raw_files = [p for p in RAW_DIR.rglob("*") if p.is_file() and not p.name.startswith(".")]
    hashes = _load_hashes()
    pending = [p for p in raw_files if hashes.get(str(p.relative_to(ROOT))) != _file_hash(p)]

    print(f"""
📊 Wiki 状态
────────────────────────
  实体页面 (entities/):  {len(entities)} 个
  概念页面 (concepts/):  {len(concepts)} 个
  综合分析 (synthesis/): {len(synthesis)} 个
  ─────────────────────
  Wiki 总页面:           {len(entities)+len(concepts)+len(synthesis)} 个

📂 原始资料
  raw/ 文件总数:         {len(raw_files)} 个
  待处理 (新增/变更):    {len(pending)} 个
{"" if not pending else chr(10).join(f"    • {p.relative_to(ROOT)}" for p in pending[:5])}
{"  ..." if len(pending) > 5 else ""}
""")


def cmd_export():
    """合并所有 wiki 页面输出到 stdout，用于深度查询。"""
    output = ["# Wiki 完整导出\n"]
    for p in sorted(WIKI_DIR.rglob("*.md")):
        rel = p.relative_to(WIKI_DIR)
        output.append(f"\n\n---\n\n## 📄 {rel}\n\n{p.read_text(encoding='utf-8')}")
    print("\n".join(output))


# ═══════════════════════════════════════════════════════════════════
#  6. 入口
# ═══════════════════════════════════════════════════════════════════

def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        sys.exit(0)

    cmd = args[0]

    if cmd == "init":
        cmd_init()
    elif cmd == "ingest":
        cmd_ingest(args[1] if len(args) > 1 else None)
    elif cmd == "lint":
        cmd_lint()
    elif cmd == "synthesis":
        if len(args) < 2:
            sys.exit("用法: python wiki.py synthesis '主题描述'")
        cmd_synthesis(args[1])
    elif cmd == "status":
        cmd_status()
    elif cmd == "export":
        cmd_export()
    else:
        print(f"❌ 未知命令: {cmd}")
        print(__doc__)
        sys.exit(1)


if __name__ == "__main__":
    main()
