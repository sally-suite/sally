/// <reference types="wps-jsapi-declare" />
import { IDocComment, IDocCommentReplyItem, IDocCommentReplyResult } from 'chat-list/types/api/doc';

/**
 * 获取文档中所有批注
 *
 * WPS JS 使用同步直接访问模型：
 *   - 批注集合：ActiveDocument.Comments（1-indexed，通过 .Item(i) 取值）
 *   - 批注文字（气泡内容）：comment.Range.Text
 *   - 被批注的原文：comment.Scope.Text
 *   - 作者：comment.Author
 *   - 时间：comment.Date
 *   - 无原生 email / resolved / replies 属性，按可用性降级处理
 */
export async function getComments(): Promise<IDocComment[]> {
    try {
        const doc = window.Application.ActiveDocument;
        const comments = doc.Comments;
        const count: number = comments.Count;
        const result: IDocComment[] = [];

        for (let i = 1; i <= count; i++) {
            const comment = comments.Item(i) as any;

            // 批注 ID：优先使用 Index 属性，否则回退到循环序号
            const id = String(comment.Index ?? i);

            // 批注气泡内的文本内容
            let content = '';
            try {
                content = comment.Range?.Text ?? '';
            } catch (_) { /* ignore */ }

            // 作者名（WPS JS 无 Email 属性，留空）
            const authorName: string = comment.Author ?? '';

            // 创建时间
            const date: string | Date = comment.Date ?? '';

            // 被批注的原文（Scope 指向文档中被高亮的 Range）
            let annotatedText = '';
            try {
                annotatedText = comment.Scope?.Text ?? '';
            } catch (_) { /* ignore */ }

            // 子回复：WPS JS 较新版本支持 Replies 集合；旧版本则跳过
            const replies: IDocComment['replies'] = [];
            try {
                const replyCollection = comment.Replies;
                if (replyCollection && replyCollection.Count > 0) {
                    for (let j = 1; j <= replyCollection.Count; j++) {
                        const reply = replyCollection.Item(j) as any;
                        replies.push({
                            id: String(reply.Index ?? j),
                            content: reply.Range?.Text ?? '',
                            authorName: reply.Author ?? '',
                            authorEmail: '',
                            date: reply.Date ?? '',
                        });
                    }
                }
            } catch (_) { /* 旧版本 WPS 不支持 Replies，忽略 */ }

            result.push({
                id,
                content,
                authorName,
                authorEmail: '',   // WPS JS 不提供作者邮箱
                date,
                resolved: false,   // WPS JS 不提供 resolved 状态
                annotatedText,
                replies,
            });
        }

        return result;
    } catch (error) {
        console.error('获取批注失败:', error);
        return [];
    }
}

/**
 * 批量回复批注
 *
 * WPS JS 较新版本可通过 comment.Reply(text) 直接回复；
 * 若不支持则降级为在相同 Scope（被批注原文范围）上添加一条新批注作为回复。
 *
 * @param replies  格式: [{ commentId: "1", replyText: "..." }, ...]
 *                 commentId 对应 getComments() 返回的 id（即 Comment.Index 字符串形式）
 */
export async function replyToComments(replies: IDocCommentReplyItem[]): Promise<IDocCommentReplyResult[]> {
    const results: IDocCommentReplyResult[] = [];

    try {
        const doc = window.Application.ActiveDocument;
        const comments = doc.Comments;
        const count: number = comments.Count;

        for (const { commentId, replyText } of replies) {
            try {
                // 根据 id（即 Index 字符串）查找批注
                const targetIndex = findCommentIndexById(comments, count, commentId);

                if (targetIndex === -1) {
                    results.push({ commentId, success: false, error: '批注未找到' });
                    continue;
                }

                const target = comments.Item(targetIndex) as any;

                // 优先尝试 WPS 较新版本提供的 Reply 方法
                let replied = false;
                try {
                    if (typeof target.Reply === 'function') {
                        target.Reply(replyText);
                        replied = true;
                    }
                } catch (_) { /* 方法不存在，走降级路径 */ }

                // 降级：在被批注原文的范围上添加一条新批注（内容前置标记区分）
                if (!replied) {
                    const scope = target.Scope as any;
                    doc.Comments.Add(scope, `[回复] ${replyText}`);
                }

                results.push({ commentId, success: true });
            } catch (e: any) {
                results.push({
                    commentId,
                    success: false,
                    error: e?.message ?? '回复批注失败',
                });
            }
        }
    } catch (error: any) {
        console.error('回复批注失败:', error);
    }

    return results;
}

/**
 * 批量删除批注
 * @param ids 批注 ID 数组。如果不传或为空，则删除所有批注。
 */
export async function deleteComments(ids?: string[]): Promise<void> {
    try {
        const doc = window.Application.ActiveDocument;
        const comments = doc.Comments;
        const count = comments.Count;

        if (!ids || ids.length === 0) {
            // 删除所有批注，建议从后往前删以避免索引变化问题
            for (let i = count; i >= 1; i--) {
                comments.Item(i).Delete();
            }
        } else {
            // 根据 ID 删除
            for (const id of ids) {
                const index = findCommentIndexById(comments, comments.Count, id);
                if (index !== -1) {
                    comments.Item(index).Delete();
                }
            }
        }
    } catch (error) {
        console.error('删除批注失败:', error);
    }
}

// ─── 工具函数 ────────────────────────────────────────────────────────────────

/**
 * 按 commentId（= Comment.Index 字符串）在批注集合中查找对应的 1-indexed 位置。
 * 同时兼容直接用数字序号作为 id 的情况。
 */
function findCommentIndexById(comments: any, count: number, commentId: string): number {
    for (let i = 1; i <= count; i++) {
        const comment = comments.Item(i) as any;
        const id = String(comment.Index ?? i);
        if (id === commentId) {
            return i;
        }
    }
    // 如果 commentId 本身就是合法序号，直接用
    const directIndex = parseInt(commentId, 10);
    if (!isNaN(directIndex) && directIndex >= 1 && directIndex <= count) {
        return directIndex;
    }
    return -1;
}