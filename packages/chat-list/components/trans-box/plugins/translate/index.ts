import { IPagePlugin } from '../types';
import { Languages } from 'lucide-react';
import Component from './translate';

const Writing: IPagePlugin = {
    id: 'translation',
    name: 'Translation',
    icon: Languages,
    shortcut: 't',
    component: Component,
    width: 450,
    mode: 'dialog'
}

export default Writing;