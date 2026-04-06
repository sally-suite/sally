import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import { cn } from 'chat-list/lib/utils';
import { User, Clock } from 'lucide-react';

interface CommentData {
  id: string;
  author: string;
  date: string;
  text: string;
}

const CommentContext = createContext<CommentData[]>([]);

// A global hover state manager to coordinate which tooltip is active
let activeCommentTracker: string | null = null;
const hoverListeners = new Set<(id: string | null) => void>();

function setActiveTooltip(id: string | null) {
  activeCommentTracker = id;
  hoverListeners.forEach(fn => fn(id));
}

export default function Comment(props: any) {
  const { id = '', author = '', date = '', text = '', children } = props;
  const parentComments = useContext(CommentContext);
  const [isHovered, setIsHovered] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Combine parent comments with the current one
  const allComments = useMemo(() => {
    return [...parentComments, { id, author, date, text }];
  }, [parentComments, id, author, date, text]);

  // Fallback ID if none provided
  const commentId = useMemo(() => id || Math.random().toString(36).substr(2, 9), [id]);

  useEffect(() => {
    const listener = (currentId: string | null) => {
      setActiveId(currentId);
    };
    hoverListeners.add(listener);
    return () => {
      hoverListeners.delete(listener);
    };
  }, []);

  const handleMouseEnter = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveTooltip(commentId);
    setIsHovered(true);
  }, [commentId]);

  const handleMouseLeave = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setIsHovered(false);
    setActiveTooltip(null);
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeCommentTracker !== commentId) {
      setActiveTooltip(commentId);
    }
  }, [commentId]);

  const isTooltipVisible = activeId === commentId;

  return (
    <CommentContext.Provider value={allComments}>
      <span 
        className={cn(
          "relative group/comment bg-yellow-200/50 border-b border-yellow-400 dark:bg-yellow-900/40 dark:border-yellow-700 cursor-pointer transition-colors duration-200",
          isHovered && "bg-yellow-300/60 dark:bg-yellow-800/60"
        )}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onMouseMove={handleMouseMove}
      >
        {children}
        
        {isTooltipVisible && (
          <div 
            className="absolute z-[100] left-0 top-full mt-1 w-72 max-h-[300px] overflow-y-auto flex flex-col shadow-xl bg-popover text-popover-foreground rounded-md border"
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={(e) => { e.stopPropagation(); setActiveTooltip(commentId); }}
            onMouseLeave={(e) => { e.stopPropagation(); setActiveTooltip(null); }}
          >
            {allComments.map((c, index) => (
              <div 
                key={c.id || index} 
                className={cn(
                  "flex flex-col p-3 gap-1", 
                  index !== allComments.length - 1 && "border-b border-border"
                )}
              >
                <div className="flex justify-between items-center text-xs w-full text-muted-foreground">
                  <div className="font-medium text-foreground flex items-center gap-1">
                    <User className="h-3 w-3" />
                    {c.author || 'Reviewer'}
                  </div>
                  {c.date && (
                    <div className="flex items-center gap-1 font-mono text-[10px]">
                      <Clock className="h-3 w-3" />
                      {new Date(c.date).toLocaleString()}
                    </div>
                  )}
                </div>
                <div className="text-secondary-foreground text-sm mt-1 whitespace-pre-wrap">{c.text}</div>
              </div>
            ))}
          </div>
        )}
      </span>
    </CommentContext.Provider>
  );
}
