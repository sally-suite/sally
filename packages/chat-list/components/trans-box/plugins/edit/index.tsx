import { IPagePlugin } from '../types';
import { PencilLine } from 'lucide-react';
// import WritingComponent from './writing';
import menu from './menu'
const Writing: IPagePlugin = {
    id: 'writing',
    name: 'Writing',
    icon: menu,
    shortcut: 'e',
    // component: WritingComponent,
    // width: 450,
}

export default Writing;