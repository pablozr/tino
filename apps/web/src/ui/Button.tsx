import type { ComponentProps } from "react";
import styles from "./Button.module.css";

export function Button({
  variant = "ghost",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: "primary" | "ghost" | "outline" }) {
  return <button type="button" className={[styles.button, styles[variant], className].filter(Boolean).join(" ")} {...props} />;
}
