import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DashboardDummyDataProvider, useDashboardDisplayFormat } from "@/components/dashboard/DashboardDisplayFormatContext";
import { formatEur, formatEurChartAxis, formatSignedEur } from "@/lib/format";

function Amount({ exact = false }: { exact?: boolean }) {
  const fmt = useDashboardDisplayFormat();
  return createElement("span", null, exact ? fmt.euroExact(23456.78) : fmt.euro(23456.78));
}

it("formats positive, negative, zero and large Euro amounts like the UI reference", () => {
  expect(formatEur(23456.78)).toBe("23,456.78\u00a0€");
  expect(formatEur(-17.48)).toBe("-17.48\u00a0€");
  expect(formatEur(1000000)).toBe("1,000,000.00\u00a0€");
  expect(formatEur(0)).toBe("0.00\u00a0€");
  expect(formatEur(-0.001)).toBe("0.00\u00a0€");
  expect(formatEur(-0.01)).toBe("-0.01\u00a0€");
  expect(formatEur(NaN)).toBe("—");
  expect(formatEur(Infinity)).toBe("—");
});

it("adds explicit signs to meaningful deltas and keeps chart axes compact", () => {
  expect(formatSignedEur(1234.56)).toBe("+1,234.56\u00a0€");
  expect(formatSignedEur(-1234.56)).toBe("-1,234.56\u00a0€");
  expect(formatSignedEur(0.001)).toBe("0.00\u00a0€");
  expect(formatEurChartAxis(10000)).toMatch(/10\s*k/);
});

it.each([false, true])("shows cents without weakening privacy masking (exact=%s)", (exact) => {
  const amount = createElement(Amount, { exact });
  expect(renderToStaticMarkup(amount)).toBe("<span>23,456.78\u00a0€</span>");
  const masked = renderToStaticMarkup(createElement(DashboardDummyDataProvider, { active: true, children: amount }));
  expect(masked).not.toContain("23,456.78");
  expect(masked).toMatch(/\.\d{2}\u00a0€/);
});
