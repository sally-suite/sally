import { Loader2, Check, AlertCircle, X, Minus } from 'lucide-react';
import { SubRunInfo } from 'chat-list/service/session';

// Sub-agent delegation (design §6.6): per-status icon for child-run tree entries.
// Shared by the history list and the desktop nav-left list.
export const SubRunStatusIcon = ({ status }: { status: SubRunInfo['status'] }) => {
  switch (status) {
    case 'running':
      return <Loader2 size={11} className="animate-spin text-emerald-500 flex-shrink-0" />;
    case 'completed':
      return <Check size={11} className="text-emerald-500 flex-shrink-0" />;
    case 'partial':
      return <AlertCircle size={11} className="text-amber-500 flex-shrink-0" />;
    case 'error':
      return <X size={11} className="text-red-500 flex-shrink-0" />;
    default:
      return <Minus size={11} className="text-gray-400 flex-shrink-0" />;
  }
};
