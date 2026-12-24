import { useEffect, useMemo, useState } from 'react';
import api from 'chat-list/api';
import { applyBuiltinOverrides } from 'chat-list/plugins/override';
import { getDocumentAgentPlugins } from 'chat-list/plugins/document-agent';
import type { IAgent } from 'chat-list/types/agent';
import type { IChatPlugin } from 'chat-list/types/plugin';
import type { OoDocumentKind } from 'chat-list/utils/oo-document-kind';
import { cacheAgentMentionLabel, getPrimaryAgentPlugin } from 'chat-list/utils/agent-mention';
import {
  documentWorkspaceAgentMentionHandle,
  documentWorkspaceAgentMentionLabel,
} from 'chat-list/utils/document-agent-display';

/**
 * Document chat column plugins + admin display-name overrides (enterprise).
 */
export function useDocumentAgentPlugins(docType: OoDocumentKind) {
  const [plugins, setPlugins] = useState<IChatPlugin[]>(() => getDocumentAgentPlugins(docType));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const base = getDocumentAgentPlugins(docType);
    setPlugins(base);
    setReady(false);

    (async () => {
      try {
        const overrides = (await api.getBuiltinAgentConfigs({ type: docType })) as Partial<IAgent>[];
        if (cancelled) return;
        if (Array.isArray(overrides) && overrides.length > 0) {
          const merged = applyBuiltinOverrides([...base], overrides);
          setPlugins(merged);
          // Cache the overridden @handle so the chat gate / roster show it on
          // first paint (before any fetch resolves) even on later visits.
          const primary = merged[0];
          const handle = (primary?.name || '').trim().replace(/\s+/g, '');
          if (handle) cacheAgentMentionLabel(`@${handle}`);
        }
      } catch {
        // non-enterprise / offline → built-in defaults
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [docType]);

  const primaryAgent = useMemo(() => getPrimaryAgentPlugin(plugins), [plugins]);
  // Overrides mutate the plugin singleton in place, so primaryAgent keeps its reference and a memo on it would freeze the pre-override handle.
  const agentMention = documentWorkspaceAgentMentionLabel(primaryAgent);
  const agentMentionHandle = documentWorkspaceAgentMentionHandle(primaryAgent);
  const agentDisplayName = primaryAgent?.name ?? '';

  return { plugins, ready, primaryAgent, agentMention, agentMentionHandle, agentDisplayName };
}
