import type { ChipTone } from "@/lib/status-tones";

export type TaskRow = {
  id: string;
  kind: string;
  title: string;
  subtitle?: string;
  tone: ChipTone;
  status: string;
  updatedAt?: Date;
  href: string;
};
