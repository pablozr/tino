import type { ComponentProps } from "react";
import styles from "./ListRow.module.css";

export function ListRow({
  compact,
  selected,
  className,
  ...props
}: ComponentProps<"li"> & { compact?: boolean; selected?: boolean }) {
  const classes = [styles.row, compact ? styles.compact : "", selected ? styles.selected : "", className];
  return <li className={classes.filter(Boolean).join(" ")} aria-current={selected || undefined} {...props} />;
}
