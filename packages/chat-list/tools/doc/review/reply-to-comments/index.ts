import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { ChatState } from "chat-list/types/plugin";
import { IDocCommentReplyItem } from 'chat-list/types/api/doc';

export const main: ITool['func'] = async ({ replies, context }: { replies: IDocCommentReplyItem[], context: ChatState }): Promise<any> => {
    return await docApi.replyToComments(replies);
};

export default {
    "name": "reply_to_comments",
    "description": "Reply to comments in the document.",
    "parameters": {
        "type": "object",
        "properties": {
            "replies": {
                "type": "array",
                "description": "List of replies to add to comments",
                "items": {
                    "type": "object",
                    "properties": {
                        "commentId": {
                            "type": "string",
                            "description": "The ID of the comment to reply to"
                        },
                        "replyText": {
                            "type": "string",
                            "description": "The text content of the reply"
                        }
                    },
                    "required": ["commentId", "replyText"]
                }
            }
        },
        "required": ["replies"]
    },
    func: main
} as unknown as ITool;
