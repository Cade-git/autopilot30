import { describe, expect, it } from "vitest";
import { createDemoState } from "@/lib/demoSeed";
import { buildExport, exportCsv, exportFile } from "@/lib/logic/exportData";

const state = createDemoState("2027-01-12");
const data = () => buildExport(state, "Demo data", "2027-01-12T10:00:00.000Z");

describe("export", () => {
  it("has a readable entry for every day", () => {
    const d = data();
    expect(d.days).toHaveLength(30);
    expect(d.days[0].meals[0].name).toMatch(/[a-z]/i);
    expect(d.days.some((x) => x.weightLb !== null)).toBe(true);
    expect(JSON.parse(exportFile(d, "json").text)).toEqual(JSON.parse(JSON.stringify(d)));
    expect(exportFile(d, "csv").name).toBe("easylean-data-2027-01-12.csv");
  });
  it("writes one CSV row per day, for Excel too", () => {
    const text = exportCsv(data());
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text.trim().split("\r\n")).toHaveLength(31);
  });
  it("escapes quotes and defuses anything a spreadsheet would run", () => {
    const d = data();
    const day = { ...d.days[0], meals: [{ slot: "breakfast" as const, name: '=HYPERLINK("http://x","hi")', eaten: true, swapped: false }, { slot: "lunch" as const, name: "Beans, rice", eaten: false, swapped: false }], extraFoods: [{ name: "@cmd", calories: 1, proteinG: 0 }] };
    const row = exportCsv({ ...d, days: [day] }).split("\r\n")[1];
    expect(row).toContain(`"'=HYPERLINK(""http://x"",""hi"")"`);
    expect(row).toContain('"Beans, rice"');
    expect(row).toContain("'@cmd");
  });
});
