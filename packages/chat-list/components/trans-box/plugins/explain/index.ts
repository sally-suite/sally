import { IPagePlugin } from '../types';
import { ScanSearch } from 'lucide-react';
import Component from './chat';

const Writing: IPagePlugin = {
    id: 'explanation',
    name: 'Explanation',
    icon: ScanSearch,
    shortcut: 'e',
    component: Component,
    width: 450,
}

export default Writing;