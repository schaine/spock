// The cta, Spock's only button (design-system/components/Cta): shadcn's
// Button restyled, with the design system's `variant`, `icon` and `showIcon` props.
// Its hit area grows back as the cta shrinks, so a press at its edge still ends inside it.
import { ArrowClockwise, type Icon } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

export const cta = cva(
  "relative hit-area inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-button px-4 py-2 font-ui text-base font-medium leading-none tracking-normal " +
    "transition-[background-color,box-shadow,transform] duration-120 ease-[ease] " +
    "motion-safe:enabled:active:scale-90 motion-safe:enabled:active:after:scale-[calc(1/0.9)] disabled:cursor-not-allowed " +
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring " +
    "[&_svg]:size-3.5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-black bg-linear-to-b from-dark-grey to-black border-t border-t-white/5 text-white shadow-[0_0_0_1px_var(--color-black)] " +
          "enabled:hover:bg-none enabled:active:bg-none " +
          "disabled:bg-none disabled:bg-hairline disabled:border-0 disabled:shadow-none disabled:text-grey",
        secondary:
          "bg-soft-grey bg-linear-to-b from-white to-soft-grey border-t border-t-hairline/50 text-black shadow-[0_0_0_1px_var(--color-hairline)] " +
          "enabled:hover:bg-none enabled:active:bg-none " +
          "disabled:bg-none disabled:bg-transparent disabled:border disabled:border-hairline disabled:shadow-none disabled:text-grey",
        destructive:
          "bg-danger text-danger-foreground enabled:hover:bg-danger-hover enabled:active:bg-danger-hover " +
          "disabled:bg-hairline disabled:text-grey",
        "destructive-secondary":
          "border border-danger bg-transparent text-danger enabled:hover:bg-danger-subtle enabled:active:bg-danger-subtle " +
          "disabled:border-hairline disabled:text-grey",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type CtaProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof cta> & {
    /** Any Phosphor icon component, e.g. Plus, Trash. */
    icon?: Icon;
    /** Show or hide the leading icon. */
    showIcon?: boolean;
  };

export function Cta({ variant, icon: IconComponent = ArrowClockwise, showIcon = true, className, children, type = "button", ...props }: CtaProps) {
  return (
    <button type={type} className={cta({ variant, className })} {...props}>
      {showIcon && <IconComponent size={14} weight="bold" aria-hidden="true" />}
      {children}
    </button>
  );
}
