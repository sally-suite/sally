/**
 * Google Docs Command Executor
 * 
 * This script provides the implementation for executing document manipulation commands
 * in Google Docs, similar to the Office JavaScript implementation.
 * 
 * Mapping:
 * §1, §2... correspond to top-level children of the Body (Paragraph, ListItem, Table)
 * §0 is the document start sentinel.
 */

// Styles mapping
const HEADING_MAP = {
    'H1': DocumentApp.ParagraphHeading.HEADING1,
    'H2': DocumentApp.ParagraphHeading.HEADING2,
    'H3': DocumentApp.ParagraphHeading.HEADING3,
    'H4': DocumentApp.ParagraphHeading.HEADING4,
    'H5': DocumentApp.ParagraphHeading.HEADING5,
    'H6': DocumentApp.ParagraphHeading.HEADING6,
    'Title': DocumentApp.ParagraphHeading.TITLE,
    'Subtitle': DocumentApp.ParagraphHeading.SUBTITLE,
    'P': DocumentApp.ParagraphHeading.NORMAL
};

const ROLE_MAP = {
    'h1': DocumentApp.ParagraphHeading.HEADING1,
    'h2': DocumentApp.ParagraphHeading.HEADING2,
    'h3': DocumentApp.ParagraphHeading.HEADING3,
    'h4': DocumentApp.ParagraphHeading.HEADING4,
    'h5': DocumentApp.ParagraphHeading.HEADING5,
    'h6': DocumentApp.ParagraphHeading.HEADING6,
    'title': DocumentApp.ParagraphHeading.TITLE,
    'subtitle': DocumentApp.ParagraphHeading.SUBTITLE,
    'body': DocumentApp.ParagraphHeading.NORMAL
};

const REVERSE_ROLE_MAP = {};
for (const role in ROLE_MAP) {
    REVERSE_ROLE_MAP[ROLE_MAP[role]] = role;
}

const REVERSE_ALIGNMENT_MAP = {
    [DocumentApp.HorizontalAlignment.LEFT]: 'start',
    [DocumentApp.HorizontalAlignment.CENTER]: 'center',
    [DocumentApp.HorizontalAlignment.RIGHT]: 'end',
    [DocumentApp.HorizontalAlignment.JUSTIFY]: 'both'
};

/**
 * Convert anchor string to index
 * @param {string} anchor 
 * @returns {number}
 */
function anchorToIndex(anchor) {
    const n = parseInt(anchor.replace('§', ''), 10);
    if (isNaN(n) || n < 0) throw new Error('Invalid anchor: ' + anchor);
    if (n === 0) return -1;
    return n - 1;
}

/**
 * Check if text is HTML
 * @param {string} text 
 * @returns {boolean}
 */
function isHtml(text) {
    if (!text || typeof text !== 'string') return false;
    const trimmed = text.trim();
    return (trimmed.startsWith('<') && trimmed.endsWith('>')) || /<[a-z][\s\S]*>/i.test(trimmed);
}

/**
 * Expand comma-separated anchors into multiple commands
 * @param {Array} commands 
 * @returns {Array}
 */
function expandCommands(commands) {
    const out = [];
    for (const cmd of commands) {
        if (!cmd.anchor) {
            out.push(cmd);
            continue;
        }
        const parts = cmd.anchor.split(',').map(s => s.trim()).filter(Boolean);
        if (parts.length <= 1) {
            out.push(cmd);
        } else {
            for (const anchor of parts) {
                out.push({ ...cmd, anchor });
            }
        }
    }
    return out;
}

/**
 * Get all top-level blocks in the document body that match the §N indexing
 * @returns {Array}
 */
function getRelevantBlocks() {
    const body = DocumentApp.getActiveDocument().getBody();
    const numChildren = body.getNumChildren();
    const blocks = [];
    for (let i = 0; i < numChildren; i++) {
        const child = body.getChild(i);
        const type = child.getType();
        if (
            type === DocumentApp.ElementType.PARAGRAPH ||
            type === DocumentApp.ElementType.LIST_ITEM ||
            type === DocumentApp.ElementType.TABLE
        ) {
            blocks.push(child);
        }
    }
    return blocks;
}

/**
 * Main entry point for executing commands
 * @param {Array} commands 
 * @returns {Object}
 */
function executeCommands(commands) {
    commands = expandCommands(commands);
    const applied = [];
    const failed = [];
    const blocks = getRelevantBlocks();
    const doc = DocumentApp.getActiveDocument();
    const body = doc.getBody();

    for (const cmd of commands) {
        try {
            const baseAnchor = cmd.anchor ? cmd.anchor.replace(/-R\d+$/, '') : '';
            const idx = baseAnchor ? anchorToIndex(baseAnchor) : -1;

            let target = null;
            if (baseAnchor === '§0' || idx === -1) {
                target = body;
            } else if (idx < blocks.length) {
                target = blocks[idx];
            } else {
                throw new Error(baseAnchor + ' out of range');
            }

            switch (cmd.action) {
                case 'replace_text':
                    cmdReplaceText(target, cmd.new_text);
                    cmd.new_text = '';
                    break;
                case 'apply_style':
                    cmdApplyStyle(target, cmd);
                    break;
                case 'insert_after':
                    cmdInsertAfter(target, cmd, body);
                    break;
                case 'delete':
                    cmdDelete(target);
                    break;
                case 'replace_cell':
                    cmdReplaceCell(target, cmd);
                    break;
                case 'add_comment':
                    cmdAddComment(target, cmd);
                    break;
                case 'ensure_bookmark':
                    const res = cmdEnsureBookmark(target, cmd);
                    applied.push({ ...cmd, ...res });
                    continue;
                case 'focus':
                    cmdFocus(target);
                    break;
                case 'get_style':
                    const style = cmdGetStyle(target);
                    applied.push({ ...cmd, ...style });
                    continue;
                default:
                    throw new Error('Unknown action: ' + cmd.action);
            }
            applied.push(cmd);
        } catch (e) {
            failed.push({ command: cmd, reason: e.message });
        }
    }

    doc.saveAndClose();

    return {
        success: failed.length === 0,
        message: 'Applied ' + applied.length + '/' + commands.length + ' commands',
        applied: applied,
        failed: failed
    };
}

/**
 * Replace text of an element
 */
function cmdReplaceText(element, newText) {
    if (isHtml(newText)) {
        if (element.getType() === DocumentApp.ElementType.BODY_SECTION) {
            element.clear();
            insertHtml(newText, newText, element);
        } else {
            const parent = element.getParent();
            insertHtml(newText, newText, element);
            element.removeFromParent();
        }
        return;
    }

    if (element.getType() === DocumentApp.ElementType.BODY_SECTION) {
        element.clear().appendParagraph(newText);
    } else if (element.editAsText) {
        // If it's a paragraph or list item
        if (element.asParagraph) {
            element.asParagraph().clear().appendText(newText);
        } else if (element.asListItem) {
            element.asListItem().clear().appendText(newText);
        } else {
            element.editAsText().setText(newText);
        }
    } else if (element.getType() === DocumentApp.ElementType.TABLE) {
        // Replace whole table with text
        const parent = element.getParent();
        const index = parent.getChildIndex(element);
        element.removeFromParent();
        parent.insertParagraph(index, newText);
    }
}

/**
 * Apply styling to an element
 */
function cmdApplyStyle(element, cmd) {
    if (element.getType() === DocumentApp.ElementType.BODY_SECTION) return;

    const isPara = element.getType() === DocumentApp.ElementType.PARAGRAPH;
    const isListItem = element.getType() === DocumentApp.ElementType.LIST_ITEM;

    if (!isPara && !isListItem) return;

    if (cmd.role && ROLE_MAP[cmd.role]) {
        element.setHeading(ROLE_MAP[cmd.role]);
    }

    if (cmd.props) {
        const p = cmd.props;
        const attributes = {};
        if (p.fontFamily !== undefined) attributes[DocumentApp.Attribute.FONT_FAMILY] = p.fontFamily;
        if (p.fontSize !== undefined) attributes[DocumentApp.Attribute.FONT_SIZE] = p.fontSize;
        if (p.bold !== undefined) attributes[DocumentApp.Attribute.BOLD] = p.bold;
        if (p.italic !== undefined) attributes[DocumentApp.Attribute.ITALIC] = p.italic;
        if (p.underline !== undefined) attributes[DocumentApp.Attribute.UNDERLINE] = p.underline;
        if (p.color !== undefined) attributes[DocumentApp.Attribute.FOREGROUND_COLOR] = p.color;

        if (Object.keys(attributes).length > 0) {
            element.setAttributes(attributes);
        }

        if (p.alignment !== undefined) {
            const MAP = {
                'start': DocumentApp.HorizontalAlignment.LEFT,
                'center': DocumentApp.HorizontalAlignment.CENTER,
                'end': DocumentApp.HorizontalAlignment.RIGHT,
                'both': DocumentApp.HorizontalAlignment.JUSTIFY
            };
            element.setAlignment(MAP[p.alignment]);
        }

        if (p.lineSpacing !== undefined) element.setLineSpacing(p.lineSpacing);
        if (p.spaceBefore !== undefined) element.setSpacingBefore(p.spaceBefore);
        if (p.spaceAfter !== undefined) element.setSpacingAfter(p.spaceAfter);
        if (p.leftIndent !== undefined) element.setIndentStart(p.leftIndent);
        if (p.rightIndent !== undefined) element.setIndentEnd(p.rightIndent);
        if (p.firstLineIndent !== undefined) element.setIndentFirstLine(p.firstLineIndent);
    }
}

/**
 * Insert a new element after the target
 */
function cmdInsertAfter(element, cmd, body) {
    let index;
    let parent;
    if (element.getType() === DocumentApp.ElementType.BODY_SECTION) {
        index = 0;
        parent = element;
    } else {
        parent = element.getParent();
        index = parent.getChildIndex(element) + 1;
    }

    const text = cmd.text || '';
    const style = cmd.style || 'P';

    if (isHtml(text)) {
        insertHtml(text, text, element);
        cmd.text = ''
        return; // Note: insertHtml doesn't return the new element yet
    }

    let newPara;
    if (style === 'LN' || style === 'LB' || style.startsWith('LN|') || style.startsWith('LB|')) {
        newPara = parent.insertListItem(index, text);
        const isOrdered = style.startsWith('LN');
        newPara.setGlyphType(isOrdered ? DocumentApp.GlyphType.NUMBER : DocumentApp.GlyphType.BULLET);
    } else {
        newPara = parent.insertParagraph(index, text);
        if (HEADING_MAP[style]) {
            newPara.setHeading(HEADING_MAP[style]);
        }
    }
    cmd.text = ''
    return newPara;
}

/**
 * Delete an element
 */
function cmdDelete(element) {
    if (element.getType() === DocumentApp.ElementType.BODY_SECTION) return;
    element.removeFromParent();
}

/**
 * Replace text in a table cell
 */
function cmdReplaceCell(element, cmd) {
    if (element.getType() !== DocumentApp.ElementType.TABLE) return;
    const table = element.asTable();
    const rowMatch = cmd.anchor.match(/-R(\d+)$/);
    if (!rowMatch) return;
    const rowIndex = parseInt(rowMatch[1], 10);
    const colIndex = cmd.col;
    const cell = table.getCell(rowIndex, colIndex);

    if (isHtml(cmd.new_text)) {
        cell.clear();
        const para = cell.getChild(0).asParagraph(); // 复用 clear() 留下的空段落
        insertHtml(cmd.new_text, cmd.new_text, para);
        // 不再需要 dummy.removeFromParent()
    } else {
        cell.clear();
        const para = cell.getChild(0).asParagraph();
        para.appendText(cmd.new_text);
    }
}

/**
 * Add a comment (requires selection in GAS)
 */
function cmdAddComment(element, cmd) {
    // In GAS, adding comments programmatically is limited via DocumentApp.
    // One way is to set a selection and then the user can add it, or use Drive API.
    // For now, we'll just log it or skip as it's not directly supported on Element.
    Logger.log('Add comment to ' + cmd.anchor + ': ' + cmd.text);
}

/**
 * Ensure a bookmark exists at the element
 */
function cmdEnsureBookmark(element, cmd) {
    const doc = DocumentApp.getActiveDocument();
    let name = cmd.bookmarkName;
    if (!name) {
        name = 'bm_' + Math.random().toString(36).substring(7);
    }

    const position = doc.newPosition(element, 0);
    const bookmark = doc.addBookmark(position);
    return { bookmarkName: name, existed: !!bookmark };
}

/**
 * Focus/Select an element
 */
function cmdFocus(element) {
    const doc = DocumentApp.getActiveDocument();
    const rangeBuilder = doc.newRange();
    rangeBuilder.addElement(element);
    doc.setSelection(rangeBuilder.build());
}

/**
 * Get the style attributes of an element
 */
function cmdGetStyle(element) {
    const type = element.getType();
    const result = {
        role: 'body',
        props: {}
    };

    if (type !== DocumentApp.ElementType.PARAGRAPH && type !== DocumentApp.ElementType.LIST_ITEM) {
        return result;
    }

    // Get Heading/Role
    const heading = element.getHeading();
    result.role = REVERSE_ROLE_MAP[heading] || 'body';

    // Get Attributes
    const attrs = element.getAttributes();
    const p = result.props;

    p.fontFamily = attrs[DocumentApp.Attribute.FONT_FAMILY];
    p.fontSize = attrs[DocumentApp.Attribute.FONT_SIZE];
    p.bold = attrs[DocumentApp.Attribute.BOLD];
    p.italic = attrs[DocumentApp.Attribute.ITALIC];
    p.underline = attrs[DocumentApp.Attribute.UNDERLINE];
    p.color = attrs[DocumentApp.Attribute.FOREGROUND_COLOR];

    // Alignment
    const alignment = element.getAlignment();
    if (alignment !== null) {
        p.alignment = REVERSE_ALIGNMENT_MAP[alignment] || 'start';
    }

    // Spacing and Indents
    p.lineSpacing = element.getLineSpacing();
    p.spaceBefore = element.getSpacingBefore();
    p.spaceAfter = element.getSpacingAfter();
    p.leftIndent = element.getIndentStart();
    p.rightIndent = element.getIndentEnd();
    p.firstLineIndent = element.getIndentFirstLine();

    return result;
}
