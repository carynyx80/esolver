import type { Market } from "@called/core";

/** The slim market shape shipped to client widgets. */
export interface BoardMarket {
  id: string;
  question: string;
  category: string;
  closesAt: string;
  yesPrice: number;
}

export const toBoard = (m: Market): BoardMarket => ({ id: m.id, question: m.question, category: m.category, closesAt: m.closesAt, yesPrice: m.yesPrice });
