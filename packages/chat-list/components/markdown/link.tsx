import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import docApi from '@api/doc';
import sheetApi from '@api/sheet';
import api from '@api/index';
import { chatActions } from 'chat-list/store/chat-adapter';
import { openUrl } from 'chat-list/utils';
import { cn } from 'chat-list/lib/utils';
import {
    isWikiFilesystemHref,
    normalizeProjectRelativePath,
    openWikiResolvedPage,
    openWorkspaceContent,
    parseDocHref,
} from 'chat-list/workspace-preview/workspace-open-target';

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
    // File links may carry doc anchors: `paper.pdf#p=12` opens the preview and jumps to page 12.
    const { path: linkPath, anchor: linkAnchor } = parseDocHref(decodedHref);
    const projectRelativePath = normalizeProjectRelativePath(linkPath);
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
            openWorkspaceContent(projectRelativePath, { store: 'project', anchor: linkAnchor });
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