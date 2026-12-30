import { Toggle } from "@/shared/ui/toggle";

/** Satu baris pilihan hasil dengan sakelar. */
export function OptionRow(props: {
  title: string;
  desc: string;
  badge?: string;
  on: boolean;
  onChange: (v: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 font-medium">
          {props.title}
          {props.badge && <span className="label-mono rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">{props.badge}</span>}
        </div>
        <div className="text-sm text-muted-foreground">{props.desc}</div>
      </div>
      {props.children}
      <Toggle on={props.on} onChange={props.onChange} label={props.title} />
    </div>
  );
}
