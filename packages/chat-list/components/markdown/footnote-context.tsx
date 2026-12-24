import React, { createContext, useState, useCallback, useMemo, useRef, useEffect } from 'react';

export interface FootnoteEntry {
  id: string;
  text: string;
}

export interface FootnoteContextType {
  entries: FootnoteEntry[];
  register: (entry: FootnoteEntry) => void;
  getIndex: (id: string) => number;
}

export const FootnoteContext = createContext<FootnoteContextType>({
  entries: [],
  register: () => {},
  getIndex: () => 0,
});

export function FootnoteProvider({ children }: { children: React.ReactNode }) {
  const [entries, setEntries] = useState<FootnoteEntry[]>([]);
  const idMapRef = useRef<Map<string, number>>(new Map());
  const counterRef = useRef(0);

  const register = useCallback((entry: FootnoteEntry) => {
    if (!idMapRef.current.has(entry.id)) {
      counterRef.current++;
      idMapRef.current.set(entry.id, counterRef.current);
      setEntries((prev) => {
        if (prev.some((e) => e.id === entry.id)) return prev;
        return [...prev, { id: entry.id, text: entry.text }];
      });
    }
  }, []);

  const getIndex = useCallback((id: string) => {
    return idMapRef.current.get(id) || 0;
  }, []);

  const value = useMemo(
    () => ({ entries, register, getIndex }),
    [entries, register, getIndex]
  );

  // Reset on unmount
  useEffect(() => {
    return () => {
      idMapRef.current.clear();
      counterRef.current = 0;
    };
  }, []);

  return (
    <FootnoteContext.Provider value={value}>
      {children}
    </FootnoteContext.Provider>
  );
}
