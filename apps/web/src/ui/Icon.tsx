import { icons } from "./icons.data.ts";

export function Icon({ name, className }: { name: keyof typeof icons; className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ flex: "none" }}
      dangerouslySetInnerHTML={{ __html: icons[name] }}
    />
  );
}
