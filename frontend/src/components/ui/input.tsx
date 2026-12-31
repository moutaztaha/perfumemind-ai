import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'flex h-10 w-full rounded-lg border border-white/[0.1] bg-white/[0.05] backdrop-blur-sm px-4 py-2 text-sm text-foreground ring-offset-background',
          'placeholder:text-foreground-muted',
          'focus:border-purple-500/50 focus:outline-none focus:ring-1 focus:ring-purple-500/30',
          'disabled:cursor-not-allowed disabled:opacity-50',
          'transition-colors duration-200',
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export { Input };
