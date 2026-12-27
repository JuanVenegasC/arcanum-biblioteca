/** Componentes base al estilo de shadcn/ui: primitivas de Radix con la apariencia propia de Arcanum. */
import { cva, type VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';
import { Dialog as D, DropdownMenu as M, Slot, Switch as S, Tabs as T } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

const button = cva(
  'inline-flex items-center justify-center gap-2 rounded-[3px] border text-[0.94rem] font-medium transition-[background-color,border-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-[1.1em] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'border-gold bg-plum text-on-plum hover:shadow-[0_0_18px_rgb(200_164_93/.4)]',
        outline: 'border-line bg-transparent text-ink hover:border-gold hover:bg-raised/50',
        ghost: 'border-transparent bg-transparent text-ink hover:bg-raised/60',
      },
      size: { md: 'min-h-11 px-4', sm: 'min-h-9 px-3 text-sm', icon: 'size-11' },
    },
    defaultVariants: { variant: 'outline', size: 'md' },
  },
);
export function Button({ variant, size, asChild, className, ...p }: ComponentProps<'button'> & VariantProps<typeof button> & { asChild?: boolean }) {
  const C = asChild ? Slot.Root : 'button';
  return <C {...(asChild ? {} : { type: p.type ?? 'button' })} className={cn(button({ variant, size }), className)} {...p} />;
}

export function Modal({ open, onOpenChange, title, description, wide, children }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string; wide?: boolean; children: ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/65" />
        <D.Content {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn('panel bound fixed top-1/2 left-1/2 z-50 flex max-h-[92dvh] w-[calc(100%-1.5rem)] -translate-1/2 flex-col p-2 shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
          {/* El contenido se desplaza dentro del marco, que queda fijo. */}
          <div className="relative z-10 min-h-0 overflow-y-auto p-4 sm:p-6">
          <D.Title className="pr-10 text-3xl">{title}</D.Title>
          {description && <D.Description className="mt-1 text-muted">{description}</D.Description>}
          <div className="mt-5">{children}</div>
          </div>
          <D.Close asChild><Button variant="ghost" size="icon" className="absolute top-3 right-3 z-10" aria-label="Cerrar"><X /></Button></D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export const Tabs = T.Root;
export const TabsContent = ({ className, ...p }: ComponentProps<typeof T.Content>) => <T.Content className={cn('pt-6', className)} {...p} />;
export function TabsList({ items, label }: { items: readonly (readonly [string, string])[]; label: string }) {
  return (
    <div className="overflow-x-auto border-b">
      <T.List aria-label={label} className="flex w-max gap-1">
        {items.map(([value, text]) => (
          <T.Trigger key={value} value={value} className="-mb-px min-h-11 border-b-2 border-transparent px-4 whitespace-nowrap text-muted hover:text-ink focus-visible:outline-offset-[-3px] data-[state=active]:border-gold data-[state=active]:text-ink">{text}</T.Trigger>
        ))}
      </T.List>
    </div>
  );
}

export const Switch = (p: ComponentProps<typeof S.Root>) => (
  <S.Root className="relative h-6 w-11 shrink-0 rounded-full border border-gold bg-bg transition-colors data-[state=checked]:bg-plum" {...p}>
    <S.Thumb className="block size-4 translate-x-[3px] rounded-full bg-gold transition-transform data-[state=checked]:translate-x-[22px] data-[state=checked]:bg-[#ebcb85]" />
  </S.Root>
);

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;
export const MenuContent = ({ className, ...p }: ComponentProps<typeof M.Content>) => (
  <M.Portal><M.Content sideOffset={8} align="end" className={cn('panel z-50 max-w-[calc(100vw-1.5rem)] min-w-52 p-1.5 shadow-2xl', className)} {...p} /></M.Portal>
);
export const MenuItem = ({ className, ...p }: ComponentProps<typeof M.Item>) => (
  <M.Item className={cn('flex min-h-10 cursor-pointer items-center gap-2.5 rounded-[2px] px-3 outline-none data-[highlighted]:bg-raised [&_svg]:size-4', className)} {...p} />
);

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block"><span className="mb-1 block text-sm text-muted">{label}</span>{children}{hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}</label>
);
