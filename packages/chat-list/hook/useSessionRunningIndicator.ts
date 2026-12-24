/**
 * 会话「运行中」标记（侧边栏/会话列表小圆点）。
 *
 * 数据源两层：
 * 1. 本地 per-session 实时状态（store/agent-run-state，由运行中会话的 SSE
 *    事件驱动）——本实例观察到 run 开始/结束，立即可信，优先采信；
 * 2. 服务端 /statuses 快照——页面刷新后本地 Map 为空时的兜底。
 *
 * ⚠️ 不能把两层 OR 起来：快照只在挂载/会话切换等时机拉取，run 结束后不会
 * 自动刷新，OR 条件会让「运行中」标记一直不消失（本地已清、快照仍是旧值）。
 * 有本地条目的会话以本地为准；快照里出现「本地没有条目」的运行中会话时
 * （页面刷新后的后台 run）才低频轮询，让这类会话结束时标记也能收敛。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getAgentLoopRunningSessions } from 'chat-list/service/agent-loop';
import { useAgentRunStates } from 'chat-list/store/agent-run-state';

/** 快照中存在本地未覆盖的运行中会话时的轮询间隔（毫秒）。 */
const SNAPSHOT_POLL_INTERVAL_MS = 30_000;

export function useSessionRunningIndicator(
    conversationId?: string,
    enabled = true,
): (sessionId: string) => boolean {
    // 订阅本地 per-session 状态：任一会话状态变化时重渲染
    const runStates = useAgentRunStates();
    const [serverRunningIds, setServerRunningIds] = useState<Set<string>>(new Set());

    // 本地运行中会话集合的稳定签名：仅在某个 run 开始/结束时变化
    const localRunningKey = useMemo(
        () => Array.from(runStates.entries())
            .filter(([, state]) => state.running)
            .map(([id]) => id)
            .sort()
            .join('\n'),
        [runStates],
    );

    // 挂载、启用、会话切换、本地 run 开始/结束时拉取服务端快照
    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        getAgentLoopRunningSessions()
            .then((ids) => {
                if (!cancelled) setServerRunningIds(new Set(ids));
            })
            .catch(() => { });
        return () => {
            cancelled = true;
        };
    }, [enabled, conversationId, localRunningKey]);

    // 快照里仍有本地没有条目的运行中会话时低频轮询：这些会话的结束没有
    // 本地事件可订阅（本实例从未观察过它们），只能靠轮询让标记消失。
    const uncoveredKey = useMemo(
        () => Array.from(serverRunningIds)
            .filter((id) => !runStates.has(id))
            .sort()
            .join('\n'),
        [serverRunningIds, runStates],
    );
    useEffect(() => {
        if (!enabled || !uncoveredKey) return;
        const timer = setInterval(() => {
            getAgentLoopRunningSessions()
                .then((ids) => setServerRunningIds(new Set(ids)))
                .catch(() => { });
        }, SNAPSHOT_POLL_INTERVAL_MS);
        return () => clearInterval(timer);
    }, [enabled, uncoveredKey]);

    // 运行中判定：本地实时状态优先，无本地条目时回退服务端快照
    return useCallback((sessionId: string) => {
        const state = runStates.get(sessionId);
        if (state) return state.running;
        return serverRunningIds.has(sessionId);
    }, [runStates, serverRunningIds]);
}
