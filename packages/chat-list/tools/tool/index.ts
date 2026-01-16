
import getToolsConfig from './get_tool_schema';
import runTool from './execute_tool';
import { ITool } from 'chat-list/types/plugin';

export const toolList: ITool[][] = [
    [
        getToolsConfig,
        runTool
    ]
];

export default toolList;
