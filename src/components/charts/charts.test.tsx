import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LineChart } from "./LineChart";

describe("charts", () => {
  it("render without NaN, empty or not", () => {
    for (const el of [
      <LineChart key="e" label="l" points={[]} />,
      <LineChart key="f" label="l" points={[{ label: "1", value: 2 }, { label: "2", value: 0 }]} />,
    ]) expect(renderToStaticMarkup(el)).not.toContain("NaN");
  });
});
