import { ITool, ChatState } from 'chat-list/types/plugin';
import gpt from '@api/gpt';
import { buildChatMessage } from 'chat-list/utils';
import { getProjectFileService } from 'chat-list/service/file';
import { IMessageBody, IMessagePart } from 'chat-list/types/chat';

const func: ITool['func'] = async ({ path, question, message, context }) => {
    const { appendMsg, updateMsg, chat } = context as ChatState;

    try {
        // Read the image file as base64
        const fileService = getProjectFileService();
        const base64Data = await fileService.readText(path as string, { encoding: 'base64' });

        // Determine MIME type from file extension
        const ext = (path as string).split('.').pop()?.toLowerCase() || 'png';
        const mimeMap: Record<string, string> = {
            png: 'image/png',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            gif: 'image/gif',
            webp: 'image/webp',
            svg: 'image/svg+xml',
            bmp: 'image/bmp',
        };
        const mimeType = mimeMap[ext] || 'image/png';
        const imageUrl = `data:${mimeType};base64,${base64Data}`;

        // Build the prompt: prefer explicit question, then message content, then default
        const userQuestion = (question as string) || message?.content || 'Please analyze and describe this image in detail.';
        const additionalContext = message?.context || '';
        const promptText = additionalContext
            ? `Context:\n${additionalContext}\n\nTask: ${userQuestion}`
            : userQuestion;

        // Build the message with image for vision model
        const content: IMessagePart[] = [
            { type: 'image_url' as const, image_url: { url: imageUrl } },
            { type: 'text' as const, text: promptText }
        ];
        const messages: IMessageBody[] = [{
            role: 'user',
            content
        }];

        let msg: any = null;
        let resultContent = '';

        await chat({
            messages,
            stream: true
        }, (done: boolean, res: any) => {
            if (!res) return;

            const content = res.content || '';
            if (content) {
                resultContent = content;

                if (!msg) {
                    msg = buildChatMessage(content, 'text');
                    appendMsg(msg);
                } else {
                    msg.content = content;
                    updateMsg(msg._id, msg);
                }
            }
        });

        return resultContent || 'Image analysis completed.';
    } catch (error: any) {
        const errMsg = `Failed to analyze image: ${error.message || error}`;
        const msg = buildChatMessage(errMsg, 'text');
        appendMsg(msg);
        return errMsg;
    }
};

export default {
    name: 'analyze_image',
    description: 'Analyze an image file. Provide the file path and get a detailed description or answer questions about the image content.',
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'The file path of the image to analyze (e.g., path/to/image.png)'
            },
            question: {
                type: 'string',
                description: 'Optional. The specific question or requirement about the image (e.g., "What text is in this image?", "Analyze the data trends in this chart"). If not provided, a general analysis will be performed.'
            }
        },
        required: ['path']
    },
    func
} as unknown as ITool;