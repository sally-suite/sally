
import getToolsConfig from './get-tool-schema';
// import runTool from './execute-tool';
import { ITool } from 'chat-list/types/plugin';

export const toolList: ITool[][] = [
    [
        getToolsConfig
    ]
];

export default toolList;
