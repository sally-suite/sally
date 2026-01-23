import { ChatState, ITool } from 'chat-list/types/plugin';
import { buildChatMessage } from 'chat-list/utils';
import * as fs from 'fs';
import * as path from 'path';

// Load prompt from markdown file
const promptPath = path.join(__dirname, 'prompt.md');
const PROMPT_TEMPLATE = fs.readFileSync(promptPath, 'utf-8');

export const func: ITool['func'] = async ({
    content,
    template,
    theme,
    context
}: {
    content: string;
    template?: string;
    theme?: string;
    context: ChatState
}): Promise<any> => {
    const { appendMsg } = context;

    try {
        // Build the message with user requirements and prompt template
        const requirements = [
            `Content: ${content}`,
            template ? `Preferred Template: ${template}` : '',
            theme ? `Theme: ${theme}` : ''
        ].filter(Boolean).join('\n');

        const message = `${requirements}\n\n---\n\n${PROMPT_TEMPLATE}`;

        appendMsg(buildChatMessage(message, 'text', 'assistant'));
        return 'Please generate the AntV Infographic DSL script according to the requirements above.';

    } catch (error) {
        const errorMsg = `Failed to create infographic: ${error instanceof Error ? error.message : 'Unknown error'}`;
        appendMsg(buildChatMessage(errorMsg, 'text', 'assistant'));
        return errorMsg;
    }
};

export default {
    "name": "create_infographic",
    "description": `Create beautiful infographics based on text content using AntV Infographic DSL. 
    
This tool helps transform data, information, and knowledge into visual language. It combines visual design with data visualization to compress complex information into intuitive symbols.

When to use:
- User requests to create an infographic, visualization, or visual diagram
- Need to visualize processes, timelines, comparisons, hierarchies, or data
- Want to present information in a more engaging visual format

The tool will guide you to generate AntV Infographic DSL syntax, which is a custom DSL for describing infographic rendering configuration. It uses indentation to describe information and is robust for AI streaming output.

Key concepts:
1. Template: Express information structure (choose from 50+ available templates)
2. Data: Infographic data including title, desc, and data items (label, desc, icon, value, etc.)
3. Theme: Style configuration including palette, font, and stylization effects

Language handling: MUST respect user's input language (e.g., Chinese input → Chinese text in DSL)`,

    "parameters": {
        "type": "object",
        "properties": {
            "content": {
                "type": "string",
                "description": `The content description for the infographic. Should be clear and concise, containing the key information to visualize. 
                
Examples:
- "Show the evolution of internet technology from Web 1.0 to AI era"
- "Compare the pros and cons of remote work vs office work"
- "Display our company's organizational structure"
- "Visualize the product development process in 5 steps"

The content should include:
- Main topic/title
- Key data points or items to display
- Any specific details like values, descriptions, or categories
- Preferred language (will be auto-detected from content)`
            },
            "template": {
                "type": "string",
                "description": `Optional. Preferred template name from the available templates. If not specified, the AI will choose the most appropriate template based on content.

Template categories:
- sequence-* : For processes, steps, timelines (e.g., sequence-timeline-simple, sequence-stairs-front-compact-card)
- list-* : For listing points or features (e.g., list-row-horizontal-icon-arrow, list-grid-badge-card)
- compare-* : For comparisons and analysis (e.g., compare-binary-horizontal-badge-card-arrow, compare-swot)
- hierarchy-* : For organizational structures and trees (e.g., hierarchy-tree-curved-line-rounded-rect-node, hierarchy-mindmap-branch-gradient-capsule-item)
- chart-* : For data visualization (e.g., chart-column-simple, chart-pie-donut-plain-text)
- relation-* : For showing relationships (e.g., relation-dagre-flow-tb-simple-circle-node)

Examples: "sequence-timeline-simple", "compare-swot", "list-grid-badge-card"`
            },
            "theme": {
                "type": "string",
                "description": `Optional. Theme configuration for styling. Can specify:
- Color palette (e.g., "palette #3b82f6 #8b5cf6 #f97316")
- Dark mode (e.g., "dark")
- Font family (e.g., "font-family Inter")
- Stylization effects (e.g., "rough" for hand-drawn, "pattern" for pattern fills, "linear-gradient" for gradients)

Examples:
- "dark" - Use dark theme
- "palette #61DDAA #F6BD16 #F08BB4" - Custom color palette
- "rough" - Hand-drawn style
- "dark palette #61DDAA #F6BD16" - Dark theme with custom colors`
            }
        },
        "required": ["content"]
    },
    func
} as unknown as ITool;
