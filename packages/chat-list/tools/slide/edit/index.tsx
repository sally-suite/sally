
import { ITool } from 'chat-list/types/plugin';
import get_slides_overview from './get_slides_overview';
import get_slide_detail from './get_slide_detail';
import get_selection from './get_selection';
import add_slide from './add_slide';
import delete_slide from './delete_slide';
import reorder_slides from './reorder_slides';
import add_shape from './add_shape';
import update_shape from './update_shape';
import delete_shape from './delete_shape';
import set_text from './set_text';
import set_text_style from './set_text_style';
import find_replace_text from './find_replace_text';
import set_shape_style from './set_shape_style';
import set_shape_geometry from './set_shape_geometry';
import set_slide_background from './set_slide_background';
import insert_image from './insert_image';
import add_table from './add_table';
import apply_theme from './apply_theme';
import edit_slide from './edit_slide';

export const tools: ITool[] = [
    get_slides_overview,
    get_slide_detail,
    get_selection,
    edit_slide,
];

export default tools;
