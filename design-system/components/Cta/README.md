# cta

The action button: a compact 32 px button with an optional leading icon, in four types and four states.

**Base:** shadcn `Button`, restyled. Figma property `type` becomes the React prop `variant` (a `type` prop would clash with the native `<button type="submit">`); `state` is not a prop: hover and pressed come from CSS, disabled from the `disabled` attribute.

## Anatomy (every type)

- Horizontal, content centred, no wrapping. No `overflow-hidden`: it would clip the hit area.
- Height `control-height-sm` (32 px), width hugs the content. **Hit area** 40 × 40 px at least (44 × 44 on a phone), invisible: `hit-area relative` (README, Polish). Padding 8 px × 16 px (`py-2 px-4`), gap 4 px (`gap-1`), radius `radius-button` (6 px).
- Leading icon, 14 × 14 px, Phosphor, **bold** weight, always `currentColor`, so it takes the label's colour in every state.
- Label: Urbanist Medium 500, 16 px, line-height 1 (`font-ui text-base font-medium leading-none`).

## Properties

| Property | Values | Default | In code |
| --- | --- | --- | --- |
| `type` | primary · secondary · destructive · destructive-secondary | primary | `variant` |
| `state` | default · hover · pressed · disabled | default | CSS states + `disabled` |
| `icon` | any Phosphor icon (instance swap) | `ArrowClockwise` | `icon={Trash}` |
| `showIcon` | true · false | true | `showIcon={false}` |

The icon is always rendered bold; swapping it never changes size, weight or colour.

## Types and states

| type | default | hover | disabled |
| --- | --- | --- | --- |
| primary | gradient `dark-grey` → `black`, top border `white` at 5%, ring 1 px `black`, label `white` | solid `black`, ring 1 px `black` | fill `hairline`, no border, no ring, label `grey` |
| secondary | gradient `white` → `soft-grey`, top border `hairline` at 50%, ring 1 px `hairline`, label `black` | solid `soft-grey`, same border and ring | transparent, border 1 px `hairline`, label `grey` |
| destructive | fill `danger`, label `danger-foreground` | fill `danger-hover` | as primary disabled |
| destructive-secondary | transparent, border 1 px `danger`, label `danger` | fill `danger-subtle`, border `danger` | as secondary disabled |

- **Pressed** = hover + `scale(0.9)`. Visual only: the button keeps its layout size.
- **Rings** are `box-shadow: 0 0 0 1px`, never a border.
- **Focus** (keyboard): 2 px outline in `ring` (tertiary-ink), offset 2 px, on every type.
- **Motion:** 120 ms ease on background, box-shadow and transform. Disabled is not interactive (`cursor: not-allowed`, no scale).
- **Reduced motion:** when the device asks for it, pressing does not shrink the button (`motion-reduce:enabled:active:scale-100`); the colour change stays.

## Build it (Tailwind 4 + shadcn/ui)

```tsx
import { cva, type VariantProps } from "class-variance-authority";
import { ArrowClockwise, type Icon } from "@phosphor-icons/react";

export const cta = cva(
  "hit-area relative inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-button px-4 py-2 font-ui text-base font-medium leading-none tracking-normal " +
  "transition-[background-color,box-shadow,transform] duration-120 ease-[ease] " +
  "enabled:active:scale-90 motion-reduce:enabled:active:scale-100 disabled:cursor-not-allowed " +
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
  }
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
```

Swap the icon with `icon={Plus}`; hide it with `showIcon={false}`. Every colour above is a token class; no hex values.

## Use

- One primary per view; secondary for the alternatives next to it.
- Destructive types only for actions that delete or cannot be undone (delete an Insight). Say what goes: "Delete Insight", not "Confirm".
- Labels are verbs, short, sentence case.

## Accessibility

- Label contrast: white on black 18.1:1, black on soft-grey 15.9:1, `danger-foreground` on `danger` 4.5:1 (just passes; on `danger-hover` 5.4:1), `danger` on paper 5.4:1, on `danger-subtle` 4.8:1.
- Disabled labels (`grey` on `hairline`, 4.3:1) are exempt from WCAG contrast; never rely on a disabled button to explain why — say it nearby.
- The secondary ring (`hairline`, 1.3:1 on paper) is decorative: the label and gradient identify the button.
- 32 px meets WCAG 2.2 AA target size (24 px); the hit area takes it to 40 px (44 px on a phone). Keep 8 px between buttons (12 px on a phone), so two hit areas never overlap.
- The icon is decorative (`aria-hidden`): the label carries the meaning, so never rely on the icon alone.
