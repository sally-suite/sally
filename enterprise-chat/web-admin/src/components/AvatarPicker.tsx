import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Smile, Trash2, Loader2, Bot, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  {
    label: '常用',
    emojis: ['🤖', '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😋', '😛', '🤪', '🤨', '🧐', '🤓', '😎', '🥳', '😏', '😴', '🤗', '🤔', '🤠', '🥺', '👏', '🙌', '🤝', '👍', '👎', '👌', '✌️', '🤞', '🫶', '🙏', '💪', '🫡', '👀', '🔥', '⭐', '🌟', '✨', '💡', '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💯', '🎉', '🎊', '🎁', '🏆'],
  },
  {
    label: '工作',
    emojis: ['💼', '📊', '📈', '📉', '📝', '📋', '🗂️', '📁', '📂', '📌', '📎', '🖇️', '✏️', '🖊️', '🖋️', '🖍️', '🔖', '🏷️', '🗃️', '🗄️', '📅', '📆', '🗓️', '⏰', '⏱️', '⌛', '💰', '💵', '💳', '🧾', '🗞️', '📰', '📓', '📔', '📒', '📕', '📗', '📘', '📙', '📚', '📖', '🔖', '🔍', '🔎', '🗝️', '🔑', '🔒', '🔓', '🧮', '📐', '📏', '✂️', '🗑️', '🏷️', '🗯️', '🗒️', '🗓️', '📐', '📎'],
  },
  {
    label: '科技',
    emojis: ['💻', '🖥️', '🖨️', '⌨️', '🖱️', '💽', '💾', '💿', '📀', '🧮', '📱', '☎️', '📞', '📟', '📠', '🔌', '🔋', '🪫', '🛠️', '🔧', '🔨', '⚙️', '🧰', '🧲', '🪛', '🔩', '🔬', '🔭', '📡', '🛰️', '🚀', '🛸', '🚁', '✈️', '🚂', '🚗', '🚕', '🚙', '🛻', '🚚', '🚛', '🏎️', '🛵', '🚲', '🛴', '⛽', '🚦', '🤖', '🦾', '🦿', '🧠', '👁️', '🕹️', '🎮', '👾', '🪩', '🔦', '🕯️', '🧯', '🛟'],
  },
  {
    label: '沟通',
    emojis: ['💬', '💭', '🗯️', '🗨️', '📞', '☎️', '📧', '📨', '📩', '📤', '📥', '📦', '📮', '📪', '📫', '📬', '📭', '🔔', '🔕', '📣', '📢', '🗣️', '👥', '👥🏻', '👤', '🫂', '🤝', '🙋', '🙋‍♂️', '🙋‍♀️', '🙆', '🙆‍♂️', '🙆‍♀️', '🙅', '💁', '🧑‍💼', '👨‍💼', '👩‍💼', '🧑‍🏫', '🧑‍💻', '👨‍💻', '👩‍💻', '🕊️', '🤟', '👋', '🖐️', '✋', '🤙', '✊', '🔗', '⛓️', '🪢', '🧷', '🔐'],
  },
  {
    label: '创意',
    emojis: ['🎨', '🎭', '🎪', '🎬', '🎤', '🎧', '🎼', '🎵', '🎶', '🎹', '🎷', '🎺', '🎸', '🪕', '🎻', '🥁', '🪘', '🎤', '📷', '📹', '🎥', '📽️', '🎞️', '📺', '📻', '🎙️', '🌈', '🪄', '🪅', '🎉', '🎆', '🎇', '✨', '🔮', '🪬', '🧿', '🧩', '🎯', '🎲', '♟️', '🏀', '⚽', '🏈', '⚾', '🎾', '🏐', '🏓', '🏸', '🥊', '🛹', '🏆', '🥇', '🥈', '🥉', '🎖️', '🎗️', '🎫', '🎟️', '🚀', '🌌'],
  },
  {
    label: '自然',
    emojis: ['🌱', '🌿', '☘️', '🍀', '🎍', '🪴', '🌲', '🌳', '🌴', '🌵', '🌾', '💐', '🌷', '🌹', '🥀', '🌺', '🌸', '🌼', '🌻', '🌞', '🌝', '🌚', '🌙', '⭐', '🌟', '☄️', '🔥', '🌈', '☀️', '⛅', '☁️', '🌩️', '🌧️', '⛈️', '❄️', '☃️', '⛄', '🌬️', '💨', '🌊', '💧', '💦', '🐱', '🐶', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🦉', '🦋', '🐝', '🐞', '🐢', '🐬', '🐳', '🦄', '🐙', '🦀'],
  },
];


const MAX_INPUT_SIZE = 5 * 1024 * 1024; // 上传前限制 5MB
const MAX_DIMENSION = 128; // 压缩后最长边，控制 base64 体积
interface AvatarPickerProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

/**
 * 头像选择组件：下拉弹窗内含「Emoji」「上传图片」两个 Tab，底部提供清除按钮。
 * 图片上传后压缩为正方形并转为 base64 data URL 保存；value 兼容 Emoji 与 data:image 字符串。
 */
export function AvatarPicker({ value, onChange, className }: AvatarPickerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'emoji' | 'upload'>('emoji');
  const [activeGroup, setActiveGroup] = useState(0);
  const [processing, setProcessing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isImage = typeof value === 'string' && value.startsWith('data:image');

  // 点击外部或按 Esc 关闭下拉
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleClear = () => {
    onChange('');
    setOpen(false);
  };

  // 将图片居中裁剪为正方形并压缩为 base64，避免超大字符串入库
  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('请选择图片文件');
      return;
    }
    if (file.size > MAX_INPUT_SIZE) {
      toast.error('图片不能超过 5MB');
      return;
    }
    setProcessing(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          // 在原始图片坐标系中取居中正方形，再整体缩放到 128×128
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          const canvas = document.createElement('canvas');
          canvas.width = MAX_DIMENSION;
          canvas.height = MAX_DIMENSION;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas 不可用');
          ctx.drawImage(img, sx, sy, side, side, 0, 0, MAX_DIMENSION, MAX_DIMENSION);
          onChange(canvas.toDataURL('image/png'));
          setOpen(false);
        } catch (e: any) {
          toast.error(e.message || '图片处理失败');
        } finally {
          setProcessing(false);
        }
      };
      img.onerror = () => {
        toast.error('图片读取失败');
        setProcessing(false);
      };
      img.src = reader.result as string;
    };
    reader.onerror = () => {
      toast.error('图片读取失败');
      setProcessing(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div ref={rootRef} className={cn('relative inline-block align-middle', className)} style={{
      marginTop:0
    }}>
      {/* 头像预览 + 选择入口合并为一个按钮 */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border bg-muted text-2xl transition-colors hover:bg-accent"
        title="点击选择头像"
      >
        {isImage ? (
          <img src={value} alt="avatar" className="h-full w-full object-cover" />
        ) : value ? (
          value
        ) : (
          <Bot className="h-6 w-6 text-muted-foreground/60" />
        )}
        <span className="absolute inset-x-0 bottom-0 bg-black/45 py-[2px] text-center text-[10px] leading-none text-white">
          更换
        </span>
      </button>
      {/* 右上角清除按钮：有头像时显示，点击清空 */}
      {value ? (
        <button
          type="button"
          title="清除头像"
          onClick={(e) => {
            e.stopPropagation();
            onChange('');
          }}
          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-destructive hover:text-destructive-foreground"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}

      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-80 rounded-lg border bg-background p-3 shadow-lg">
          {/* Tabs */}
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
            <button
              type="button"
              onClick={() => setTab('emoji')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-sm px-2 py-1 text-sm transition-colors',
                tab === 'emoji' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Smile className="h-4 w-4" />
              Emoji
            </button>
            <button
              type="button"
              onClick={() => setTab('upload')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-sm px-2 py-1 text-sm transition-colors',
                tab === 'upload' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Upload className="h-4 w-4" />
              上传图片
            </button>
          </div>

          {tab === 'emoji' ? (
            <>
              <div className="mb-2 flex flex-wrap gap-1">
                {EMOJI_GROUPS.map((g, i) => (
                  <button
                    key={g.label}
                    type="button"
                    onClick={() => setActiveGroup(i)}
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-xs transition-colors',
                      activeGroup === i
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent'
                    )}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <div className="grid max-h-44 grid-cols-8 gap-2 overflow-auto p-2">
                {EMOJI_GROUPS[activeGroup].emojis.map((e, i) => (
                  <button
                    key={`${e}-${i}`}
                    type="button"
                    onClick={() => {
                      onChange(e);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-md text-xl hover:bg-accent',
                      value === e && 'bg-accent ring-1 ring-primary'
                    )}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                  e.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="outline"
                disabled={processing}
                onClick={() => fileInputRef.current?.click()}
              >
                {processing ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="mr-1.5 h-4 w-4" />
                )}
                {processing ? '处理中...' : '选择本地图片'}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                支持常见图片格式，最大 5MB；
                <br />
                将自动裁剪为正方形并压缩为 base64（128×128）。
              </p>
            </div>
          )}

          {/* Footer: 清除按钮 */}
          <div className="mt-3 flex items-center justify-between border-t pt-3">
            <span className="text-xs text-muted-foreground">
              {isImage ? '当前：图片头像' : value ? `当前：${value}` : '当前：未设置（保存时默认 🤖）'}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-destructive"
              disabled={!value}
              onClick={handleClear}
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              清除
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default AvatarPicker;

