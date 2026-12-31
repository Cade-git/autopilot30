"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/** A link that loads its page ahead of the tap: once it is `warm`, or as soon as a finger, pointer or the keyboard reaches it. */
export function WarmLink({ warm = false, ...props }: Omit<ComponentProps<typeof Link>, "prefetch"> & { warm?: boolean }) {
  const [near, setNear] = useState(false);
  const reach = () => setNear(true);
  return <Link {...props} prefetch={warm || near} onTouchStart={reach} onMouseEnter={reach} onFocus={reach} />;
}
