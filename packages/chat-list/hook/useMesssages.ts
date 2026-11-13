import { useState, useMemo, useCallback, useRef } from 'react';
import { uuid } from '../utils';
import { IChatMessages, ChatMessageWithoutId } from '../types/message';



const TIME_GAP = 5 * 60 * 1000;
let lastTs = 0;
const TYPING_ID = '_TYPING_';

const makeMsg = (msg: ChatMessageWithoutId, id?: string) => {
    const ts = msg.createdAt || Date.now();
    const hasTime = msg.hasTime || ts - lastTs > TIME_GAP;

    if (hasTime) {
        lastTs = ts;
    }

    return {
        ...msg,
        _id: msg._id || id || uuid(),
        createdAt: ts,
        position: msg.position || 'left',
        hasTime,
    };
};

export default function useMessages(initialState: ChatMessageWithoutId[] = []) {
    const initialMsgs: IChatMessages = useMemo(() => initialState.map((t) => makeMsg(t)), [initialState]);
    const [messages, setMessages] = useState(initialMsgs);
    const isTypingRef = useRef(false);
    /** Ids currently in the list — synchronous dedupe guard for appendMsg. */
    const liveIdsRef = useRef<Set<string>>(new Set(initialMsgs.map((m) => String(m._id))));

    const prependMsgs = useCallback((msgs: IChatMessages) => {
        for (const m of msgs) liveIdsRef.current.add(String(m._id));
        setMessages((prev: IChatMessages) => [...msgs, ...prev]);
    }, []);

    const updateMsg = useCallback((id: string, msg: ChatMessageWithoutId) => {
        setMessages((prev) => prev.map((t) => (t._id === id ? makeMsg(msg, id) : t)));
    }, []);

    const appendMsg = useCallback((msg: ChatMessageWithoutId) => {
        const newMsg = makeMsg(msg);
        // Idempotent by `_id`: replaying a live agent-loop stream (re-attach)
        // re-emits bubbles the client already rendered — update in place rather
        // than duplicating them. Server-assigned ids (`msg-*`, `tool-*`, `ui-*`)
        // are stable, so this is safe for every event type.
        //
        // The Set is mutated synchronously so a burst of events handled in one
        // tick cannot append the same id twice before a render commits.
        const id = String(newMsg._id ?? '');
        const dedupable = id !== '' && !id.startsWith('_');
        if (dedupable && liveIdsRef.current.has(id)) {
            // TODO(temp-diag): symptom debugging — remove once tool-card display is confirmed.
            console.warn('[chat:diag] appendMsg dedupe hit (update in place)', id, newMsg.type);
            isTypingRef.current = false;
            setMessages((prev) => prev.map((t) => (t._id === id ? newMsg : t)));
            return;
        }
        if (dedupable) liveIdsRef.current.add(id);
        if (isTypingRef.current) {
            isTypingRef.current = false;
            updateMsg(TYPING_ID, newMsg);
        } else {
            setMessages((prev) => [...prev, newMsg]);
        }
    }, []);

    const deleteMsg = useCallback((id: string) => {
        liveIdsRef.current.delete(String(id));
        setMessages((prev) => prev.filter((t) => t._id !== id));
    }, []);

    const resetList = useCallback((list: IChatMessages = []) => {
        liveIdsRef.current = new Set(list.map((m) => String(m._id)));
        setMessages(list);
    }, []);
    const setTyping = useCallback(function (typing: boolean) {
        if (typing === isTypingRef.current) return;

        if (typing) {
            appendMsg({
                _id: TYPING_ID,
                type: 'typing'
            });
        } else {
            deleteMsg(TYPING_ID);
        }

        isTypingRef.current = typing;
    }, [appendMsg, deleteMsg]);

    return {
        typing: isTypingRef.current,
        messages,
        prependMsgs,
        appendMsg,
        updateMsg,
        deleteMsg,
        resetList,
        setTyping
    };
}
