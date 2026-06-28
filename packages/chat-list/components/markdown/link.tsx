import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import docApi from '@api/doc';
import sheetApi from '@api/sheet';
import api from '@api/index';
import useChatState from 'chat-list/hook/useChatState';
import { openUrl } from 'chat-list/utils';
import { cn } from 'chat-list/lib/utils';

export default function Link(props: any = {}) {
    const { href, children, ...rest } = props;
    const { setDataContext, docType, currentProject } = useChatState();
    // 使用 useState 跟踪解析状态：'pending' | 'found' | 'not_found'
    const [resolveState, setResolveState] = React.useState<'idle' | 'loading' | 'found' | 'not_found'>('idle');

    let decodedHref = '';
    try {
        decodedHref = href ? decodeURIComponent(href) : '';
    } catch (e) {
        decodedHref = href || '';
    }
    const isAnchor = decodedHref.startsWith('§') || /^T\d+/.test(decodedHref);
    const isCellRef = decodedHref.startsWith('!');
    const isWikiLink = decodedHref.startsWith('/wiki/') && !decodedHref.startsWith('/wiki/resolve:');
    const isResolveLink = decodedHref.startsWith('/wiki/resolve:');
    const baseClass =
        "inline-flex items-center py-0.5 rounded-sm " +
        "text-primary font-medium cursor-pointer transition-all";
    const openInNewWindow = (e: Event) => {
        e.preventDefault();
        openUrl(decodedHref)
    }

    // [[页面名]] 解析链接：调用服务端 resolve，再派发 wiki_navigate 事件
    if (isResolveLink) {
        const pageName = decodeURIComponent(decodedHref.replace('/wiki/resolve:', ''));

        const onClick = async (e: React.MouseEvent) => {

            e.preventDefault();
            const projectId = currentProject?.id;
            
            if (typeof projectId == 'undefined' || projectId == null)
                return;

            setResolveState('loading');
            try {
                const result = await api.wikiResolveLink({ projectId, pageName });
                if (result?.path) {
                    setResolveState('found');
                    window.dispatchEvent(new CustomEvent('wiki_navigate', {
                        detail: { path: result.path }
                    }));
                } else {
                    setResolveState('not_found');
                    // 3 秒后自动恢复 idle，允许再次点击
                    setTimeout(() => setResolveState('idle'), 3000);
                }
            } catch (err) {
                console.error('Failed to resolve wiki link:', err);
                setResolveState('idle');
            }
        };

        // 根据状态渲染不同样式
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

    // Wiki 内部链接（已含路径）：直接派发导航事件
    if (isWikiLink) {
        const onClick = (e: React.MouseEvent) => {
            e.preventDefault();
            const wikiPath = decodedHref.replace(/^\/\wiki\//, '');
            window.dispatchEvent(new CustomEvent('wiki_navigate', {
                detail: { path: wikiPath }
            }));
        };

        return (
            <a
                href={decodedHref}
                onClick={onClick}
                className={baseClass}
                {...rest}
            >
                <span>{children}</span>
            </a>
        );
    }

    if (isAnchor || isCellRef) {
        const onClick = async (e: React.MouseEvent) => {
            e.preventDefault();
            if (isAnchor) {
                // 解析表格单元格锚点: T1-R0-C2 → anchor: "T1-R0", col: 2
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
            setDataContext('');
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