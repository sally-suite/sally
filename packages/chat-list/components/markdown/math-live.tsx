declare global {
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace JSX {
        interface IntrinsicElements {
            'math-field': React.DetailedHTMLProps<React.HTMLAttributes<MathfieldElement>, MathfieldElement>;
        }
    }
}

import { FileOutputIcon, X } from "lucide-react";
import { MathfieldElement } from "mathlive";
import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
} from "../ui/dialog";
import docApi from '@api/doc';
import { useTranslation } from "react-i18next";

interface MathLiveDialogProps {
  initialValue?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  title?: string;
  description?: string;
}

export default React.memo(function MathLiveDialog({ 
  initialValue = "",
  open,
  onOpenChange,
}: MathLiveDialogProps) {
  const [value, setValue] = useState<string>(initialValue);
 const { t } = useTranslation(['base']);
  const onInsert = async () => {
    await docApi.insertText(`\\[\n\n${value}\n\n\\]`, {
      type: 'text'
    });
  };

  const handleClose = () => {
    onOpenChange?.(false);
  };

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  return (
    <Dialog open={open}>      
      <DialogContent className="max-w-4xl" hideHeaderClose={true}>
        <div className="relative w-full py-4 px-2 flex flex-col items-center justify-center">
          <style>
            {`
              math-field {
                font-size: 20px;
                padding-top: 20px;
                padding-bottom: 20px;
                width: 100%;
                min-height: 80px;
                border: 1px solid #d1d5db;
                border-radius: 6px;
                padding-left: 12px;
                padding-right: 12px;
              }
              math-field::part(menu-toggle) {
                display: none;
              }
              math-field:focus-within {
                outline: 2px solid #3b82f6;
                border-radius: 6px;
                background: #FFF;
              }
              math-field::part(.ML__virtual-keyboard-toggle){
                margin-left: 8px;
              }
            `}
          </style>
          
          <math-field
            onInput={(e: any) => setValue(e.target.value)}
            className="mb-4"
          >
            {value}
          </math-field>
          
          <div className="flex flex-row items-center space-x-2 self-end mt-2">
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleClose}
            >
              <X className="w-4 h-4 mr-2" />
              {t('common.close')}
            </Button>
            <Button 
              variant="default" 
              size="sm"
              onClick={onInsert}
            >
              <FileOutputIcon className="w-4 h-4 mr-2" />
               {t('common.insert')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
});

// // 使用示例组件
// export function MathLiveExample() {
//   const [open, setOpen] = useState(false);

//   return (
//     <div className="p-4">
//       {/* 方式1: 使用trigger prop */}
//       <MathLiveDialog
//         open={open}
//         onOpenChange={setOpen}
//         trigger={
//           <Button>
//             打开数学公式编辑器
//           </Button>
//         }
//         initialValue="x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}"
//       />
      
//       {/* 方式2: 手动控制open状态 */}
//       <Button 
//         onClick={() => setOpen(true)}
//         className="ml-2"
//         variant="outline"
//       >
//         手动打开编辑器
//       </Button>
//     </div>
//   );
// }