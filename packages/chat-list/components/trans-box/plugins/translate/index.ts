import { IPagePlugin } from '../types';
import { Languages } from 'lucide-react';
import Component from './translate';

const Writing: IPagePlugin = {
    id: 'translate',
    name: 'Translation',
    icon: Languages,
    shortcut: 't',
    component: Component
}

export default Writing;