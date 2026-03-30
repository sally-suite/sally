import { Footnote } from "chat-list/types/api/doc";
import { ITableOption } from "chat-list/types/api/sheet";
import { WordStyleConfig } from "chat-list/types/word-style";
import { markdownToWordOOXML } from "chat-list/utils/mark-to-ooxml";
import { convertFlatOpcToAnchored } from "chat-list/utils/ooxml-converter";

/**
 * Get the Word host object from webview
 * The host object is injected into the webview by the VSTO add-in
 */
export const getDocHost = () => {
    if (!(window as any)?.chrome?.webview) {
        throw new Error('No webview2 found, please install webview2 runtime')
    }
    if (!(window as any).chrome.webview?.hostObjects?.sync?.word) {
        throw new Error('Word host not found')
    }

    return (window as any).chrome.webview.hostObjects.sync.word;
}

/**
 * Insert a table into the document
 * @param value 2D array of values
 * @param options Table formatting options
 */
export const insertTable = async (value: string[][], options: ITableOption): Promise<void> => {
    const word = getDocHost();
    await word.insertTable(
        JSON.stringify(value),
        JSON.stringify(options)
    );
}

/**
 * Insert text into the document
 * @param value Text to insert
 * @param options Insert options including type, position, and style
 */
export const insertText = async (value: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'markdown' | 'ooxml' | 'base64' | 'svg'
    position?: Word.InsertLocation,
    style?: WordStyleConfig
} = {
        type: 'text',
        position: Word.InsertLocation.after
    }): Promise<void> => {
    const word = getDocHost();
    if (options.type == 'ooxml') {
        await word.insertOoxml(value, options.position)
    } else {
        const curStyle = await getCurrentCursorStyle();
        const ooxmls = await markdownToWordOOXML(value, {
            ...options.style,
            ...curStyle
        });
        for (const item of ooxmls) {
            await word.insertOoxml(item.ooxml, options.position)
        };
    }
}

/**
 * Insert a file from base64 string
 * @param base64String Base64 encoded file content
 * @param position Insert position
 */
export const insertFileFromBase64 = async (base64String: string, position: 'End' | 'After' | 'Replace' = 'End'): Promise<void> => {
    const word = getDocHost();
    await word.insertFileFromBase64(
        base64String,
        position
    );
}

/**
 * Insert a footnote into the document
 * @param footnote Footnote data
 */
export const insertFootnote = async (footnote: Footnote): Promise<void> => {
    const word = getDocHost();
    await word.insertFootnote(
        JSON.stringify(footnote)
    );
}

/**
 * Insert an image into the document
 * @param base64 Base64 encoded image data
 * @param width Image width in pixels
 * @param height Image height in pixels
 * @param altTitle Alt title for the image
 * @param altDescription Alt description for the image
 * @param position Insert position
 */
export const insertImage = async (
    base64: string,
    width?: number,
    height?: number,
    altTitle?: string,
    altDescription?: string,
    position?: string
): Promise<void> => {
    const word = getDocHost();
    await word.insertImage(
        base64,
        width || 600,
        height || 400,
        altTitle || '',
        altDescription || '',
        position || 'End'
    );
}

/**
 * Get the currently selected text
 * @returns Promise<string> Selected text
 */
export const getSelectedText = async (): Promise<string> => {
    const word = getDocHost();
    // const ooxml = await word.getSelectedOoxml();
    // try {
    //     const content = await convertFlatOpcToAnchored(ooxml, {
    //         imageMode: 'skip',
    //         showParagraphNumber: false
    //     })
    //     return content;
    // } catch (error) {
    //     console.error("处理Office内容时出错:", error);
    //     return word.getSelectedText();
    // }
}

/**
 * Register a selection change event handler
 * @param callback Callback function for selection changes
 * @returns Cleanup function
 */
export const registSelectEvent = async (callback: (text: string, type?: string) => void) => {
    const word = getDocHost();
    const eventName = 'onSelectionChanged';
    console.log('registSelectEvent');
    (window as any).chrome.webview.addEventListener('message',async (event: any) => {
        console.log(event)
        const ooxml = event.data;
        //if (message.type === 'wordSelectionChanged') {
        // callback(message);
        //}
        try {
            const content = await convertFlatOpcToAnchored(ooxml, {
                imageMode: 'skip',
                showParagraphNumber: false
            })
            callback(content);
        } catch (error) {
            console.error("处理Office内容时出错:", error);
            const selectedText = await word.getSelectedText();
            callback(selectedText);
        }
    });

    await word.registSelectEvent(eventName);

    return () => {
        console.log('=====')
        word.unregistSelectEvent(eventName);
    };
}

/**
 * Show a side panel
 * @param name Panel name
 * @param type Panel type
 */
export const showSidePanel = async (name: string, type: string): Promise<void> => {
    const word = getDocHost();
    await word.showSidePanel(name, type);
}

/**
 * Get information about the currently selected image
 * @returns Promise with title, description, and src
 */
export const getSelectedImageInfo = async (): Promise<{ title: string; description: string; src: string }> => {
    const word = getDocHost();
    const result = await word.getSelectedImageInfo();
    return JSON.parse(result);
}

/**
 * Deselect the current selection
 */
export const deselect = (): void => {
    // const word = getDocHost();
    // word.deselect();
}

/**
 * Open a dialog
 * @param url URL for the dialog
 * @param options Dialog options
 * @param callback Callback function for dialog result
 */
export const openDialog = async (url: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {
    window.addEventListener('message', (event: any) => {
        if (event.data && event.data.type === 'dialogResult') {
            callback && callback(event.data.result);
        }
    });
    window.open(url, '_blank', `width=${options.width || 800},height=${options.height || 600}`);
}

/**
 * Run a script in the Word context
 * @param script Script code to execute
 * @returns Promise<any> Script result
 */
export const runScript = async (script: string): Promise<any> => {
    const word = getDocHost();
    const result = await word.runScript(script);
    try {
        return JSON.parse(result);
    } catch (e) {
        return result;
    }
}

/**
 * Set image style
 * @param option Image style options including alignment, width, height, and caption
 */
export const setImageStyle = async (option: {
    alignment: "left" | "center" | "right";
    width?: number;
    height?: number;
    caption?: boolean;
}): Promise<void> => {
    const word = getDocHost();
    await word.setImageStyle(JSON.stringify(option));
}

/**
 * Add equation numbering
 * @param options Equation numbering options
 */
export const addEquationNumbering = async (options?: any): Promise<void> => {
    const word = getDocHost();
    await word.addEquationNumbering(JSON.stringify(options || {}));
}

/**
 * Batch add equation numbering
 * @param options Equation numbering options
 */
export const batchAddEquationNumbering = async (options?: any): Promise<void> => {
    const word = getDocHost();
    await word.batchAddEquationNumbering(JSON.stringify(options || {}));
}

/**
 * Get document as OOXML
 * @returns Promise<string> OOXML string
 */
export const getOoxml = async (): Promise<string> => {
    const word = getDocHost();
    const result = await word.getOoxml();
    return result;
}

/**
 * Update document with OOXML
 * @param ooxml OOXML string
 */
export const updateOoxml = async (ooxml: string): Promise<void> => {
    const word = getDocHost();
    await word.updateOoxml(ooxml);
}

/**
 * Get document content
 * @returns Promise<string> Document content
 */
export const getDocumentContent = async (): Promise<string> => {
    const word = getDocHost();
    const result = await word.getDocumentContent();
    return result;
}

/**
 * Update document content
 * @param content Document content
 */
export const updateDocumentContent = async (content: string): Promise<void> => {
    const word = getDocHost();
    await word.updateDocumentContent(content);
}

/**
 * Execute document commands
 * @param commands Array of commands to execute
 * @returns Promise with command results
 */
export const executeCommands = async (commands: any[]): Promise<any> => {
    const word = getDocHost();
    const result = await word.executeCommands(JSON.stringify(commands));
    try {
        return JSON.parse(result);
    } catch (e) {
        return result;
    }
}

/**
 * Get all comments in the document
 * @returns Promise with array of comments
 */
export const getComments = async (): Promise<any[]> => {
    const word = getDocHost();
    const result = await word.getComments();
    try {
        return JSON.parse(result);
    } catch (e) {
        return result;
    }
}

/**
 * Reply to comments
 * @param replies Array of reply items with commentId and replyText
 * @returns Promise with reply results
 */
export const replyToComments = async (replies: any[]): Promise<any[]> => {
    const word = getDocHost();
    const result = await word.replyToComments(JSON.stringify(replies));
    try {
        return JSON.parse(result);
    } catch (e) {
        return result;
    }
}

export const replaceTextAndComment = async (options: {
    searchText: string;
    replaceText: string;
    commentText?: string;
}): Promise<void> => {
    const word = getDocHost();
    await word.replaceTextAndComment(JSON.stringify(options));
}

export const setTableStyle = (): any => {

}

export const moveCursor = (): any => {

}

export const setTitleStyle = (): any => {

}

export const setParagraphStyle = (): any => {

}

export const removeLineBreaks = (): any => {

}

export const insertParagraph = (): any => {

}

export const insertTitle = (): any => {

}

export const getCurrentCursorStyle = async (): Promise<WordStyleConfig> => {
    const word = getDocHost();
    const result = await word.getCurrentCursorStyle();
    try {
        return JSON.parse(result);
    } catch (e) {
        return result;
    }
}