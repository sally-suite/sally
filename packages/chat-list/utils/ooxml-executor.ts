/**
 * OOXMLCommandExecutor
 * 执行层：接收 §N 指令，通过 Office JS 直接操作 Word 文档
 *
 * 流程:
 *   1. readDocument()         → 读取当前 OOXML，转成锚点格式给 LLM
 *   2. executeCommands([...]) → LLM 输出指令，按 §N 索引找段落执行
 *
 * 不修改文档结构（不加 ContentControl），操作完成后不留痕迹
 */

import OOXMLConverter from './ooxml-converter';

// ─────────────────────────────────────────────
// 指令类型
// ─────────────────────────────────────────────

type ICommand =
    | { action: 'replace_text';  anchor: string; new_text: string }
    | { action: 'change_style';  anchor: string; new_style: string }
    | { action: 'insert_after';  anchor: string; style: string; text: string }
    | { action: 'delete';        anchor: string }
    | { action: 'replace_cell';  anchor: string; col: number; new_text: string };

interface ICommandResult {
    success: boolean;
    message: string;
    applied: ICommand[];
    failed: Array<{ command: ICommand; reason: string }>;
}

// ─────────────────────────────────────────────
// 样式映射：锚点格式标签 → Word 样式名
// ─────────────────────────────────────────────

const STYLE_TAG_TO_WORD: Record<string, string> = {
    H1: 'Heading 1',
    H2: 'Heading 2',
    H3: 'Heading 3',
    H4: 'Heading 4',
    H5: 'Heading 5',
    H6: 'Heading 6',
    P:  'Normal',
    LB: 'List Bullet',
    LN: 'List Number',
};

// ─────────────────────────────────────────────
// 核心工具
// ─────────────────────────────────────────────

/**
 * §N → 0-based 索引
 * "§3" → 2
 */
function anchorToIndex(anchor: string): number {
    const n = parseInt(anchor.replace('§', ''), 10);
    if (isNaN(n) || n < 1) throw new Error(`Invalid anchor: ${anchor}`);
    return n - 1;
}

/**
 * "§7-R1" → { tableIndex: 6, rowIndex: 1 }
 */
function parseCellAnchor(anchor: string): { tableIndex: number; rowIndex: number } {
    const m = anchor.match(/^§(\d+)-R(\d+)$/);
    if (!m) throw new Error(`Invalid cell anchor: ${anchor}`);
    return {
        tableIndex: parseInt(m[1], 10) - 1,
        rowIndex: parseInt(m[2], 10),
    };
}

// ─────────────────────────────────────────────
// 指令执行
// ─────────────────────────────────────────────

export async function executeCommands(commands: ICommand[]): Promise<ICommandResult> {
    const applied: ICommand[] = [];
    const failed: Array<{ command: ICommand; reason: string }> = [];

    // 逐条执行，保证顺序（后一条依赖前一条的结果）
    for (const cmd of commands) {
        try {
            await executeSingleCommand(cmd);
            applied.push(cmd);
        } catch (e: any) {
            failed.push({ command: cmd, reason: e.message });
        }
    }

    return {
        success: failed.length === 0,
        message: `Applied ${applied.length}/${commands.length} commands`,
        applied,
        failed,
    };
}

async function executeSingleCommand(cmd: ICommand): Promise<void> {
    switch (cmd.action) {
        case 'replace_text':  return cmdReplaceText(cmd);
        case 'change_style':  return cmdChangeStyle(cmd);
        case 'insert_after':  return cmdInsertAfter(cmd);
        case 'delete':        return cmdDelete(cmd);
        case 'replace_cell':  return cmdReplaceCell(cmd);
        default:
            throw new Error(`Unknown action: ${(cmd as any).action}`);
    }
}

// ─────────────────────────────────────────────
// replace_text
// 替换段落的纯文本内容，保留段落样式
// ─────────────────────────────────────────────

async function cmdReplaceText(cmd: Extract<ICommand, { action: 'replace_text' }>): Promise<void> {
    await Word.run(async (ctx) => {
        const idx = anchorToIndex(cmd.anchor);
        const paragraphs = ctx.document.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (idx >= paragraphs.items.length) {
            throw new Error(`§${idx + 1} out of range (${paragraphs.items.length} paragraphs)`);
        }

        const para = paragraphs.items[idx];
        // 清空段落内所有 range，插入新文本
        const range = para.getRange(Word.RangeLocation.content);
        range.insertText(cmd.new_text, Word.InsertLocation.replace);
        await ctx.sync();
    });
}

// ─────────────────────────────────────────────
// change_style
// 修改段落样式（H1/H2/P/LB 等标签 → Word 样式名）
// ─────────────────────────────────────────────

async function cmdChangeStyle(cmd: Extract<ICommand, { action: 'change_style' }>): Promise<void> {
    await Word.run(async (ctx) => {
        const idx = anchorToIndex(cmd.anchor);
        const paragraphs = ctx.document.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (idx >= paragraphs.items.length) {
            throw new Error(`§${idx + 1} out of range`);
        }

        const wordStyle = STYLE_TAG_TO_WORD[cmd.new_style] ?? cmd.new_style;
        paragraphs.items[idx].styleBuiltIn = wordStyle as any;
        await ctx.sync();
    });
}

// ─────────────────────────────────────────────
// insert_after
// 在指定段落后插入新段落
// ─────────────────────────────────────────────

async function cmdInsertAfter(cmd: Extract<ICommand, { action: 'insert_after' }>): Promise<void> {
    await Word.run(async (ctx) => {
        const idx = anchorToIndex(cmd.anchor);
        const paragraphs = ctx.document.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (idx >= paragraphs.items.length) {
            throw new Error(`§${idx + 1} out of range`);
        }

        const wordStyle = STYLE_TAG_TO_WORD[cmd.style] ?? cmd.style;
        const afterRange = paragraphs.items[idx].getRange(Word.RangeLocation.end);

        // 插入段落符 + 文本
        const newPara = afterRange.insertParagraph(cmd.text, Word.InsertLocation.after);
        newPara.styleBuiltIn = wordStyle as any;
        await ctx.sync();
    });
}

// ─────────────────────────────────────────────
// delete
// 删除指定段落
// ─────────────────────────────────────────────

async function cmdDelete(cmd: Extract<ICommand, { action: 'delete' }>): Promise<void> {
    await Word.run(async (ctx) => {
        const idx = anchorToIndex(cmd.anchor);
        const paragraphs = ctx.document.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (idx >= paragraphs.items.length) {
            throw new Error(`§${idx + 1} out of range`);
        }

        // 选中整段（含段落符），清空内容
        // Office JS 没有直接删段落的 API，用 delete() 清空 range
        const range = paragraphs.items[idx].getRange(Word.RangeLocation.whole);
        range.delete();
        await ctx.sync();
    });
}

// ─────────────────────────────────────────────
// replace_cell
// 替换表格单元格内容
// anchor = "§7-R1"，col 从 0 开始
// ─────────────────────────────────────────────

async function cmdReplaceCell(cmd: Extract<ICommand, { action: 'replace_cell' }>): Promise<void> {
    await Word.run(async (ctx) => {
        const { tableIndex, rowIndex } = parseCellAnchor(cmd.anchor);

        const tables = ctx.document.body.tables;
        tables.load('items');
        await ctx.sync();

        if (tableIndex >= tables.items.length) {
            throw new Error(`Table §${tableIndex + 1} not found (${tables.items.length} tables)`);
        }

        const table = tables.items[tableIndex];
        const cell = table.getCell(rowIndex, cmd.col);
        cell.load('body');
        await ctx.sync();

        const range = cell.body.getRange(Word.RangeLocation.content);
        range.insertText(cmd.new_text, Word.InsertLocation.replace);
        await ctx.sync();
    });
}