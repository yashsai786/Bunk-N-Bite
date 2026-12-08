import { describe, it, expect } from "vitest";
import {
  validateStudentRows,
  generateValidationReportCsv,
} from "@/features/students/utils/xlsxHelper";

describe("Spreadsheet & Bulk Import (Module F)", () => {
  it("validates valid rows, normalizes whitespace, and flags invalid emails and duplicates", () => {
    // Arrange
    const rows = [
      { rowNumber: 2, name: "  Aarav Patel ", email: " AARAV@DAU.AC.IN " },
      { rowNumber: 3, name: "Duplicate", email: "aarav@dau.ac.in" },
      { rowNumber: 4, name: "Bad Email", email: "not-an-email" },
      { rowNumber: 5, name: "", email: "empty@dau.ac.in" },
    ];

    // Act
    const result = validateStudentRows(rows, []);

    // Assert
    expect(result.validRows.length).toBe(2);
    expect(result.validRows[0]?.email).toBe("aarav@dau.ac.in");
    expect(result.invalidRows.length).toBe(2);
  });

  it("generates a CSV validation report containing row statuses", () => {
    // Arrange
    const result = validateStudentRows(
      [{ rowNumber: 2, name: "Aarav", email: "aarav@dau.ac.in" }],
      []
    );

    // Act
    const csv = generateValidationReportCsv([...result.validRows, ...result.invalidRows]);

    // Assert
    expect(csv).toContain("aarav@dau.ac.in");
    expect(csv).toContain("Valid");
  });
});
