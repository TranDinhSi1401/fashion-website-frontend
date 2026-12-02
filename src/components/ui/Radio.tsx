import { InputHTMLAttributes, ReactNode, forwardRef, useId } from 'react';
import { cn } from '../../utils/cn';
import styles from './Checkbox.module.css';

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
}

const Radio = forwardRef<HTMLInputElement, RadioProps>(function Radio(
  { label, className = '', id, disabled = false, ...props },
  ref
) {
  const generatedId = useId();
  const inputId = id || props.name || generatedId;

  return (
    <label
      htmlFor={inputId}
      className={cn(
        'inline-flex items-center gap-2.5 text-base font-normal text-content-primary',
        disabled ? 'cursor-not-allowed text-content-disabled' : 'cursor-pointer',
        className
      )}
    >
      <input
        ref={ref}
        id={inputId}
        type="radio"
        disabled={disabled}
        className={cn(
          'h-[18px] w-[18px] shrink-0 rounded-full border-[1.5px] border-line bg-surface-body',
          'disabled:cursor-not-allowed disabled:bg-surface-disabled',
          styles.control
        )}
        {...props}
      />
      {label && <span>{label}</span>}
    </label>
  );
});

export default Radio;
