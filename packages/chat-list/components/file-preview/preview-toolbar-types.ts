/** Sally preview top-bar actions (share / edit / close / open-with, etc.). */
export interface PreviewToolbarIcon {
    mount(container: HTMLElement): { dispose(): void };
}

export interface PreviewToolbarAction {
    id: string;
    label: string;
    kind: 'action';
    icon?: PreviewToolbarIcon;
    toolbar?: {
        placement?: string;
        order?: number;
        showLabel?: boolean;
        priority?: number;
    };
    run: () => void;
}
