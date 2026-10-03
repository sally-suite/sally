import * as React from 'react';
import { cn } from '@/lib/utils';

interface RadioGroupContextValue {
  value?: string;
  onValueChange?: (value: string) => void;
}

const RadioGroupContext = React.createContext<RadioGroupContextValue>({});

interface RadioGroupProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
}

const RadioGroup = React.forwardRef<HTMLDivElement, RadioGroupProps>(
  ({ className, defaultValue, value, onValueChange, ...props }, ref) => {
    const [innerValue, setInnerValue] = React.useState<string | undefined>(defaultValue ?? value);
    const currentValue = value !== undefined ? value : innerValue;
    return (
      <RadioGroupContext.Provider
        value={{
          value: currentValue,
          onValueChange: (v) => {
            setInnerValue(v);
            onValueChange?.(v);
          },
        }}
      >
        <div ref={ref} className={cn('grid gap-2', className)} {...props} />
      </RadioGroupContext.Provider>
    );
  }
);
RadioGroup.displayName = 'RadioGroup';

interface RadioGroupItemProps extends React.InputHTMLAttributes<HTMLInputElement> {
  value: string;
}

const RadioGroupItem = React.forwardRef<HTMLInputElement, RadioGroupItemProps>(
  ({ className, id, value, onChange, ...props }, ref) => {
    const ctx = React.useContext(RadioGroupContext);
    const checked = ctx.value === value;
    const radioId = id ?? `radio-${value}`;
    return (
      <input
        ref={ref}
        id={radioId}
        type="radio"
        value={value}
        checked={checked}
        onChange={(e) => {
          if (e.target.checked) ctx.onValueChange?.(value);
          onChange?.(e);
        }}
        className={cn('h-4 w-4 shrink-0 accent-primary', className)}
        {...props}
      />
    );
  }
);
RadioGroupItem.displayName = 'RadioGroupItem';

export { RadioGroup, RadioGroupItem };
