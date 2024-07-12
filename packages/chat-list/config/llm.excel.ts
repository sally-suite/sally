// <SelectItem className="h-6 cursor-pointer" value="gpt-3.5-turbo">GPT-3.5</SelectItem>
// <SelectItem className="h-6 cursor-pointer" value="gpt-4">GPT-4</SelectItem>
//  } else if (model === 'gemini-pro' || model === 'gemini-pro-vision') {

export const MODEL_LIST = [
    {
        value: 'gpt-3.5-turbo',
        name: 'GPT-3.5'
    },
    // {
    //     value: 'gpt-4',
    //     name: 'GPT-4'
    // },
    {
        value: 'gpt-4o',
        name: 'GPT-4o'
    },
    // {
    //     value: 'glm-4-air',
    //     name: 'GLM-4-AIR'
    // },
    // {
    //     value: 'glm-4',
    //     name: 'GLM-4'
    // },
    // {
    //     value: 'deepseek-chat',
    //     name: 'DEEPSEAK'
    // },
    // {
    //     value: 'gemini-pro',
    //     name: 'GEMINI'
    // },
    // {
    //     value: 'gemini-pro-vision',
    //     name: 'GEMINI VISION'
    // },
]

export const DEFAULT_MODEL = 'gpt-3.5-turbo';


export const VISION_MODEL_LIST = [
    // {
    //     value: 'gemini-pro-vision',
    //     name: 'GEMINI PRO VISION'
    // },
    // {
    //     value: 'gpt-4-vision-preview',
    //     name: 'GPT-4 VISION'
    // },
    // {
    //     value: 'glm-4v',
    //     name: 'GLM-4V'
    // }, 
    {
        value: 'gpt-4o',
        name: 'GPT-4o'
    },
];