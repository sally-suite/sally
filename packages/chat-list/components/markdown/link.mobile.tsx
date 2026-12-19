/**
 * Mobile (Capacitor) variant of the chat markdown Link component.
 *
 * The mobile chat page has no workspace preview column, so project-file
 * links can't open a preview pane. Instead, tapping a project-relative
 * path downloads the file via the project file service and hands it to
 * the system share sheet (save to Files / Downloads, AirDrop, etc.).
 *
 * Capacitor plugins are NOT bundled here (not resolvable from the
 * sally-chat webpack build) — they are invoked through the native bridge
 * injected on `window.Capacitor.Plugins`.
 */
import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import docApi from '@api/doc';
import sheetApi from '@api/sheet';
import api from '@api/index';
import { chatActions } from 'chat-list/store/chat-adapter';
import { openUrl } from 'chat-list/utils';
import { cn } from 'chat-list/lib/utils';
import { fail } from 'chat-list/components/ui/use-toast';
import { getProjectFileService } from 'chat-list/service/file';
import {
    isWikiFilesystemHref,
    normalizeProjectRelativePath,
    openWikiResolvedPage,
    openWorkspaceContent,
} from 'chat-list/workspace-preview/workspace-open-target';

/** Minimal shape of the Capacitor plugins used here (native-shell injected). */
interface CapacitorFilesystemPlugin {
    writeFile(options: { path: string; data: string; directory: string; recursive?: boolean }): Promise<{ uri: string }>;
}
interface CapacitorSharePlugin {
    share(options: { title?: string; files?: string[]; dialogTitle?: string }): Promise<void>;
}
function getNativePlugins(): { Filesystem?: CapacitorFilesystemPlugin; Share?: CapacitorSharePlugin } {
    return ((window as any).Capacitor?.Plugins ?? {}) as {
        Filesystem?: CapacitorFilesystemPlugin;
        Share?: CapacitorSharePlugin;
    };
}

async function blobToBase64(blob: Blob): Promise<string> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return btoa(binary);
}

/**
 * Fetch the project file and open the system share sheet. Directory.Cache
 * keeps the temp file out of user-visible storage; `Share` handles the
 * platform-specific file-provider plumbing (FileProvider on Android,
 * temporary file access on iOS).
 */
async function downloadAndShare(relPath: string) {
    const { Filesystem, Share } = getNativePlugins();
    if (!Filesystem || !Share) {
        fail('当前环境不支持文件下载');
        return;
    }
    try {
        const blob = await getProjectFileService().readBlob(relPath);
        const base64 = await blobToBase64(blob);
        const name = decodeURIComponent(relPath.split('/').pop() || 'file');
        const result = await Filesystem.writeFile({
            path: name,
            data: base64,
            directory: 'Cache',
            recursive: true,
        });
        await Share.share({ title: name, files: [result.uri] });
    } catch (e: any) {
        console.error('share file failed:', relPath, e);
        fail(`文件下载失败：${e?.message || e}`);
    }
}

export default function Link(props: any = {}) {
    const { href, children, ...rest } = props;
    const docType = chatActions.docType;
    const removeDataContextItemByType = chatActions.removeDataContextItemByType;
    const currentProject = chatActions.currentProject;
    const [resolveState, setResolveState] = React.useState<'idle' | 'loading' | 'found' | 'not_found'>('idle');

    let decodedHref = '';
    try {
        decodedHref = href ? decodeURIComponent(href) : '';
    } catch (e) {
        decodedHref = href || '';
    }
    const isDocStableAnchor = docType === 'doc' && /^@[\w-]+$/.test(decodedHref);
    const isAnchor = decodedHref.startsWith('§') || /^T\d+/.test(decodedHref) || isDocStableAnchor;
    const isCellRef = decodedHref.startsWith('!');
    const isWikiLink = decodedHref.startsWith('wiki/');
    const projectRelativePath = normalizeProjectRelativePath(decodedHref);
    const baseClass =
        "inline-flex items-center py-0.5 rounded-sm " +
        "text-primary font-medium cursor-pointer transition-all";
    const openInNewWindow = (e: Event) => {
        e.preventDefault();
        openUrl(decodedHref)
    }

    if (isWikiLink) {
        if (isWikiFilesystemHref(decodedHref)) {
            const onClick = (e: React.MouseEvent) => {
                e.preventDefault();
                openWorkspaceContent(decodedHref, { store: 'project' });
            };
            return (
                <a href={decodedHref} onClick={onClick} className={baseClass} {...rest}>
                    <span>{children}</span>
                </a>
            );
        }

        const pageName = decodedHref.replace(/^wiki\//, '');

        const onClick = async (e: React.MouseEvent) => {
            e.preventDefault();
            const projectId = currentProject?.id;
            if (projectId == null) return;

            setResolveState('loading');
            try {
                const result = await api.wikiResolveLink({ projectId, pageName });
                if (result?.path) {
                    setResolveState('found');
                    openWikiResolvedPage(result.path);
                } else {
                    setResolveState('not_found');
                    setTimeout(() => setResolveState('idle'), 3000);
                }
            } catch (err) {
                console.error('Failed to resolve wiki link:', err);
                setResolveState('idle');
            }
        };

        const stateClass = resolveState === 'not_found'
            ? 'border border-dashed border-red-400 text-red-500 bg-red-50 dark:bg-red-950/30 rounded py-0 px-0.5'
            : resolveState === 'loading'
                ? 'opacity-60 cursor-wait'
                : '';

        const stateSuffix = resolveState === 'not_found' ? ' ⚠️' : '';

        return (
            <a
                href={decodedHref}
                onClick={onClick}
                className={cn(baseClass, stateClass)}
                title={resolveState === 'not_found' ? `Wiki 页面 "${pageName}" 不存在` : undefined}
                {...rest}
            >
                <span>{children}{stateSuffix}</span>
            </a>
        );
    }

    if (projectRelativePath) {
        const onClick = (e: React.MouseEvent) => {
            e.preventDefault();
            void downloadAndShare(projectRelativePath);
        };
        return (
            <a href={decodedHref} onClick={onClick} className={baseClass} {...rest}>
                <span>{children}</span>
            </a>
        );
    }

    if (isAnchor || isCellRef) {
        const onClick = async (e: React.MouseEvent) => {
            e.stopPropagation();
            e.preventDefault();
            if (isAnchor) {
                const cellMatch = decodedHref.match(/^(T\d+-R\d+)-C(\d+)$/);
                if (cellMatch) {
                    await docApi.executeCommands([{
                        action: 'focus',
                        anchor: cellMatch[1],
                        col: parseInt(cellMatch[2], 10),
                    }]);
                } else {
                    await docApi.executeCommands([{ action: 'focus', anchor: decodedHref }]);
                }
            } else if (isCellRef) {
                const cellAddr = decodedHref.substring(1);
                if (cellAddr.includes('!')) {
                    const [sheetName, range] = cellAddr.split('!');
                    await sheetApi.activeSheet(sheetName, range);
                } else {
                    const info = await sheetApi.getSheetInfo();
                    await sheetApi.activeSheet(info.current, cellAddr);
                }
            }
            removeDataContextItemByType?.('selected_text');
        };

        return (
            <a
                href={isAnchor ? `#${decodedHref}` : undefined}
                onClick={onClick}
                className={baseClass}
                {...rest}
            >
                <span>{children}</span>
                <ArrowUpRight size={14} className="opacity-70" />
            </a>
        );
    }

    return (
        <a
            onClick={openInNewWindow}
            className={baseClass}
            {...rest}
        >
            <span>{children}</span>
            <ArrowUpRight size={14} className="opacity-70" />
        </a>
    );
}
