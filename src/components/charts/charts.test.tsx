import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BarStrip } from "./BarStrip";
import { LineChart } from "./LineChart";
import { Sparkline } from "./Sparkline";

describe("charts", () => {
  it("render without NaN, empty or not", () => {
    for (const el of [
      <BarStrip key="a" title="t" bars={[]} />,
      <BarStrip key="b" title="t" bars={[{ value: 0, label: "a" }, { value: 5, label: "b", bad: true }]} />,
      <Sparkline key="c" label="s" values={[]} />,
      <Sparkline key="d" label="s" values={[3, 3]} />,
      <LineChart key="e" label="l" points={[]} />,
      <LineChart key="f" label="l" points={[{ label: "1", value: 2 }, { label: "2", value: 0 }]} />,
    ]) expect(renderToStaticMarkup(el)).not.toContain("NaN");
  });
});
