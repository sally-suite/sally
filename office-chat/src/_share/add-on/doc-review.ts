/// <reference types="office-js" />
import { IDocComment, IDocCommentReplyItem, IDocCommentReplyResult } from 'chat-list/types/api/doc';

export async function getComments(): Promise<IDocComment[]> {
  return await Word.run(async (context) => {
    const comments = context.document.body.getComments();
    comments.load("items");
    await context.sync();

    // Load all comment properties
    comments.items.forEach((comment) => {
      comment.load(["id", "content", "authorName", "authorEmail", "date", "resolved"]);
      comment.replies.load("items");
    });
    await context.sync();

    // Load reply properties + get annotated range text
    const rangePromises = comments.items.map((comment) => {
      comment.replies.items.forEach((reply) => {
        reply.load(["id", "content", "authorName", "authorEmail", "date"]);
      });

      // Get the range of text the comment is anchored to
      const range = comment.getRange();
      range.load("text");
      return range;
    });
    await context.sync();

    // Build JSON result
    const result: IDocComment[] = comments.items.map((comment, index) => ({
      id: comment.id,
      content: comment.content,
      authorName: comment.authorName,
      authorEmail: comment.authorEmail,
      date: comment.creationDate,
      resolved: comment.resolved,
      annotatedText: rangePromises[index].text,  // 批注所在的文字
      replies: comment.replies.items.map((reply) => ({
        id: reply.id,
        content: reply.content,
        authorName: reply.authorName,
        authorEmail: reply.authorEmail,
        date: reply.creationDate,
      })),
    }));

    return result;
  });
}

export async function replyToComments(replies: IDocCommentReplyItem[]): Promise<IDocCommentReplyResult[]> {
  // replies 格式: [{ commentId: "xxx", replyText: "xxx" }, ...]
  return await Word.run(async (context) => {
    const comments = context.document.body.getComments();
    comments.load("items");
    await context.sync();

    comments.items.forEach((comment) => comment.load("id"));
    await context.sync();

    const results: IDocCommentReplyResult[] = [];

    for (const { commentId, replyText } of replies) {
      const target = comments.items.find((c) => c.id === commentId);
      if (target) {
        target.reply(replyText);
        results.push({ commentId, success: true });
      } else {
        results.push({ commentId, success: false, error: "批注未找到" });
      }
    }

    await context.sync(); // 一次性提交所有回复
    return results;
  });
}

export async function deleteComments(ids?: string[]): Promise<void> {
  return await Word.run(async (context) => {
    const comments = context.document.body.getComments();
    comments.load("items");
    await context.sync();

    if (!ids || ids.length === 0) {
      for (const comment of comments.items) {
        comment.delete();
      }
    } else {
      for (const id of ids) {
        const comment = comments.items.find((c) => c.id === id);
        if (comment) {
          comment.delete();
        }
      }
    }
    await context.sync();
  });
}