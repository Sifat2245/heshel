import React from 'react';
import { LucideIcon, Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark' | 'outline';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'none';
  icon?: LucideIcon;
  className?: string;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  loading = false,
  disabled = false,
  variant = 'primary',
  size = 'md',
  type = 'button',
  onClick,
  className = '',
  icon: Icon,
  ...props
}) => {
  const baseClasses =
    'inline-flex items-center justify-center text-base font-semibold rounded-xl transition duration-150 select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

  const variants = {
    primary: 'bg-[#e02f21] hover:bg-[#c22417] text-white shadow-sm shadow-red-500/20 active:scale-[0.98]',
    secondary: 'bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 active:scale-[0.98]',
    ghost: 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300',
    danger: 'bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-300',
    dark: 'bg-black hover:bg-gray-800 text-white shadow-sm active:scale-[0.98]',
    outline: 'border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300',
  };

  const sizes = {
    xs: 'px-3 py-1.5 gap-1.5',
    sm: 'px-3.5 py-2 gap-1.5',
    md: 'px-5 py-2.5 gap-2',
    lg: 'px-6 py-3.5 gap-2.5',
    none: '',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`${baseClasses} ${variants[variant] || variants.primary} ${sizes[size] ?? sizes.md} ${className}`}
      {...props}
    >
      {loading ? (
        <>
          <Loader2
            className={`${
              size === 'xs' || size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'
            } animate-spin flex-shrink-0`}
          />
          {children && <span>{children}</span>}
        </>
      ) : (
        <>
          {Icon && (
            <Icon
              size={size === 'xs' ? 14 : size === 'sm' ? 16 : size === 'lg' ? 20 : 18}
              className="flex-shrink-0"
            />
          )}
          {children}
        </>
      )}
    </button>
  );
};

export default Button;
