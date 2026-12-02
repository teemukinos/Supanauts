import type { Metadata } from 'next';
export const metadata: Metadata = { robots: { index: false, follow: false } };
import type { ReactNode } from "react";
import "../account.css";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
