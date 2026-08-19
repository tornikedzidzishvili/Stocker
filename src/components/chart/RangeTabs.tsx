"use client";

import { Tabs } from "@/components/ui";
import type { CandleRange } from "@/lib/types";

const RANGES: readonly CandleRange[] = ["1D", "5D", "1M", "3M", "6M", "1Y", "5Y"];

export const RANGE_ITEMS = RANGES.map((value) => ({ value, label: value }));

export interface RangeTabsProps {
  value: CandleRange;
  onValueChange: (range: CandleRange) => void;
}

/** The chart's time window. Interval is left to the market layer's default. */
export function RangeTabs({ value, onValueChange }: RangeTabsProps) {
  return (
    <Tabs<CandleRange>
      ariaLabel="Chart range"
      variant="segmented"
      size="sm"
      items={RANGE_ITEMS}
      value={value}
      onValueChange={onValueChange}
    />
  );
}
