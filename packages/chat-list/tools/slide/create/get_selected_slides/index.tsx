
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';


export const func = async () => {
    const slides = await slideApi.getSelectedSlides();
    if (!slides || slides.length === 0) {
        return "No slides selected";
    }
    return JSON.stringify(slides);
};

export default {
    type: 'function',
    name: 'get_selected_slides',
    description: "Get the content of the selected slides in the current presentation document. The return value is a JSON string representing an array of slide objects, ",
    parameters: {
        "type": "object",
        "properties": {
        },
        "required": [
        ]
    },
    func
} as unknown as ITool;

