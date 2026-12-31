import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-purple-500/50 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-r from-purple-600 to-purple-500 text-white shadow-purple-glow hover:from-purple-500 hover:to-purple-400',
        secondary:
          'border border-white/[0.1] bg-white/[0.05] backdrop-blur-sm text-foreground hover:bg-white/[0.1] hover:border-white/[0.2]',
        ghost:
          'text-foreground-muted hover:text-foreground hover:bg-white/[0.05]',
        gold:
          'bg-gradient-to-r from-gold-600 to-gold-500 text-white shadow-gold-glow hover:from-gold-500 hover:to-gold-400',
        destructive:
          'bg-red-600/80 text-white hover:bg-red-600',
        link:
          'text-purple-400 underline-offset-4 hover:underline hover:text-purple-300',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 px-3 text-xs',
        lg: 'h-12 px-6 text-base',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
