/**
 * 文档批注/评论类操作（ONLYOFFICE）
 *
 * 获取/删除基于 executeMethod 的 GetAllComments / RemoveComments；
 * 回复批注在编辑器上下文（callCommand）使用 ApiComment.AddReply 实现。
 */
import {
  IDocComment,
  IDocCommentReplyItem,
  IDocCommentReplyResult,
} from 'chat-list/types/api/doc';
import { callMethod, setScope } from './doc-utils';

/** 获取当前编辑者用户名（取不到时用默认值） */
function getCurrentUserName(): string {
  const Asc: any = (window as any).Asc;
  return (Asc && Asc.plugin && Asc.plugin.info && Asc.plugin.info.userName) || 'User';
}

/**
 * 添加一条批注到当前选中位置。
 */
export const addComment = async (comment: { text: string; authorName?: string }): Promise<void> => {
  await callMethod('AddComment', [
    {
      UserName: comment.authorName || getCurrentUserName(),
      Text: comment.text,
      Time: Math.floor(Date.now() / 1000),
    },
  ]);
};

/** 将 ONLYOFFICE 评论对象映射为统一的 IDocComment 结构（尽力映射） */
function mapComment(raw: any): IDocComment {
  return {
    id: raw.Id ?? raw.id ?? String(raw.Time ?? ''),
    content: raw.Text ?? raw.text ?? '',
    authorName: raw.UserName ?? raw.userName ?? '',
    authorEmail: raw.UserEmail ?? raw.authorEmail ?? '',
    date: raw.Time ?? raw.date ?? new Date(),
    resolved: !!(raw.Resolved ?? raw.resolved),
    annotatedText: raw.QuoteText ?? raw.annotatedText ?? '',
    replies: (raw.Replies ?? raw.replies ?? []).map((r: any) => ({
      id: r.Id ?? r.id ?? '',
      content: r.Text ?? r.text ?? '',
      authorName: r.UserName ?? r.userName ?? '',
      authorEmail: r.UserEmail ?? r.authorEmail ?? '',
      date: r.Time ?? r.date ?? new Date(),
    })),
  };
}

/**
 * 获取文档所有批注。
 */
export const getComments = async (): Promise<IDocComment[]> => {
  try {
    const list = await callMethod<any[]>('GetAllComments', []);
    if (Array.isArray(list)) {
      return list.map(mapComment);
    }
    return [];
  } catch (e) {
    console.warn('[only-chat] getComments 失败:', e);
    return [];
  }
};

/**
 * 回复批注。
 *
 * 通过 callCommand 在编辑器上下文使用 ApiComment.AddReply 实现：
 *   doc.GetAllComments() 获取全部批注，按 GetId() 匹配 commentId，
 *   命中后调用 comment.AddReply(replyText, 当前用户名, undefined, -1) 追加回复。
 * 返回每个 commentId 的回复结果。
 */
export const replyToComments = async (replies: IDocCommentReplyItem[]): Promise<IDocCommentReplyResult[]> => {
  // 命令函数运行在与插件隔离的上下文中，无法引用模块函数，只能通过 Asc.scope 读取外部数据
  setScope({
    userName: getCurrentUserName(),
    items: replies.map((r) => ({ commentId: r.commentId, replyText: r.replyText })),
  });

  const [flags, reasons] = await new Promise<[number[], string[]]>((resolve, reject) => {
    try {
      (window as any).Asc.plugin.callCommand(
        () => {
          const doc = Api.GetDocument();
          const comments = doc.GetAllComments() || [];
          const flags: number[] = [];
          const reasons: string[] = [];

          Asc.scope.items.forEach((item: { commentId: string; replyText: string }) => {
            try {
              let target: any = null;
              try {
                target = comments.find(
                  (c: any) => typeof c.GetId === 'function' && c.GetId() === item.commentId
                );
              } catch (e) {
                target = null;
              }
              if (!target) {
                throw new Error(`未找到对应批注（commentId=${item.commentId}）`);
              }
              // AddReply(sText, sAuthorName, sUserId, nPos)：nPos=-1 表示追加到回复末尾
              target.AddReply(item.replyText, Asc.scope.userName, undefined, -1);
              flags.push(1);
              reasons.push('');
            } catch (e: any) {
              flags.push(0);
              reasons.push((e && e.message) || String(e));
            }
          });

          // callCommand 回调只能返回字符串，无法返回对象，因此序列化为 JSON 回传
          return JSON.stringify([flags, reasons]);
        },
        false,
        true,
        (v: any) => {
          try {
            resolve(JSON.parse(v) || [[], []]);
          } catch (e) {
            resolve([[], []]);
          }
        }
      );
    } catch (e) {
      reject(e);
    }
  });

  return replies.map((r, i) =>
    flags[i] === 1
      ? { commentId: r.commentId, success: true }
      : { commentId: r.commentId, success: false, error: reasons[i] || '回复失败' }
  );
};

/**
 * 删除批注。
 *
 * @param ids 要删除的批注 id 列表；为空时删除所有批注。
 */
export const deleteComments = async (ids?: string[]): Promise<void> => {
  let targetIds = ids;
  if (!targetIds || targetIds.length === 0) {
    const comments = await getComments();
    targetIds = comments.map((c) => c.id).filter(Boolean);
  }
  if (targetIds.length === 0) return;
  await callMethod('RemoveComments', [targetIds]);
};
