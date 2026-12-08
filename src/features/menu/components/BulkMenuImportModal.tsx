/**
 * Bulk CSV menu import modal for Canteen Owners.
 * Parses CSV files, validates against the selected canteen's dynamic categories,
 * prevents duplicates, previews rows, and imports valid items into Firebase.
 */
import React, { useState } from "react";
import { Download, FileSpreadsheet, Upload, AlertCircle, CheckCircle2, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { FoodItem } from "@/features/bunk/types";

const VALID_CATEGORIES = ["Breakfast", "Snacks", "Meals", "Drinks", "Desserts"] as const;
type FoodCategory = (typeof VALID_CATEGORIES)[number];

interface ParsedMenuRow {
  rowNumber: number;
  name: string;
  category: FoodCategory | string;
  price: number;
  available: boolean;
  description: string;
  image: string;
  prepTime: string;
  status: "valid" | "duplicate" | "invalid";
  reason?: string;
}

interface ImportResult {
  total: number;
  added: number;
  skippedDuplicates: number;
  invalid: number;
  failed: number;
}

interface BulkMenuImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  canteenId: string;
  existingFoods: FoodItem[];
  validCategories?: string[];
  onImportItem: (item: Omit<FoodItem, "id">) => Promise<void>;
}

/** Parses a single CSV line, preserving commas inside double-quoted values. */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function BulkMenuImportModal({
  isOpen,
  onClose,
  canteenId,
  existingFoods,
  validCategories,
  onImportItem,
}: BulkMenuImportModalProps) {
  const [rows, setRows] = useState<ParsedMenuRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const resetState = () => {
    setRows([]);
    setFileName("");
    setResult(null);
    setIsImporting(false);
  };

  const handleClose = () => {
    if (isImporting) return;
    resetState();
    onClose();
  };

  const handleDownloadTemplate = () => {
    const csv = [
      "name,category,price,available,description,image,prepTime",
      '"Masala Dosa",Breakfast,60,true,"Crispy dosa with sambar and chutney","",10-12 mins',
      '"Veg Biryani",Meals,110,true,"Aromatic basmati rice with raita","",15 mins',
      '"Cold Coffee",Drinks,50,true,"Chilled iced coffee","",5 mins',
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "menu_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const rawLines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      if (rawLines.length < 2) {
        toast.error("CSV file must include a header row and at least one item row.");
        setRows([]);
        return;
      }

      const headers = parseCsvLine(rawLines[0]!).map((h) => h.toLowerCase());
      const nameIdx = headers.indexOf("name");
      const catIdx = headers.indexOf("category");
      const priceIdx = headers.indexOf("price");
      const availIdx = headers.indexOf("available");
      const descIdx = headers.indexOf("description");
      const imgIdx = headers.indexOf("image");
      const prepIdx = headers.indexOf("preptime");

      if (nameIdx === -1 || catIdx === -1 || priceIdx === -1) {
        toast.error("CSV must contain 'name', 'category', and 'price' columns.");
        setRows([]);
        return;
      }

      const existingNames = new Set(
        existingFoods
          .filter((f) => f.canteenId === canteenId)
          .map((f) => f.name.trim().toLowerCase())
      );
      const seenInCsv = new Set<string>();

      const parsed: ParsedMenuRow[] = rawLines.slice(1).map((line, idx) => {
        const cols = parseCsvLine(line);
        const name = (cols[nameIdx] || "").trim();
        const rawCat = (cols[catIdx] || "").trim();
        const rawPrice = (cols[priceIdx] || "").trim();
        const rawAvail = availIdx >= 0 ? (cols[availIdx] || "").trim().toLowerCase() : "true";
        const description = descIdx >= 0 ? (cols[descIdx] || "").trim() : "";
        const image = imgIdx >= 0 ? (cols[imgIdx] || "").trim() : "";
        const prepTime = prepIdx >= 0 ? (cols[prepIdx] || "").trim() : "10 mins";

        const allowedCategories =
          validCategories && validCategories.length > 0
            ? validCategories
            : [...VALID_CATEGORIES];
        const matchedCat = allowedCategories.find(
          (c) => c.toLowerCase() === rawCat.toLowerCase()
        );
        const priceNum = Number(rawPrice);

        let available = true;
        let availValid = true;
        if (rawAvail === "" || rawAvail === "true" || rawAvail === "yes" || rawAvail === "1" || rawAvail === "available") {
          available = true;
        } else if (rawAvail === "false" || rawAvail === "no" || rawAvail === "0" || rawAvail === "unavailable") {
          available = false;
        } else {
          availValid = false;
        }

        if (!name) {
          return {
            rowNumber: idx + 2,
            name: "(Empty)",
            category: rawCat,
            price: priceNum || 0,
            available,
            description,
            image,
            prepTime,
            status: "invalid",
            reason: "Item name is required",
          };
        }
        if (!matchedCat) {
          return {
            rowNumber: idx + 2,
            name,
            category: rawCat,
            price: priceNum || 0,
            available,
            description,
            image,
            prepTime,
            status: "invalid",
            reason: `Invalid category "${rawCat}"`,
          };
        }
        if (!Number.isFinite(priceNum) || priceNum <= 0) {
          return {
            rowNumber: idx + 2,
            name,
            category: matchedCat,
            price: 0,
            available,
            description,
            image,
            prepTime,
            status: "invalid",
            reason: "Price must be a positive number",
          };
        }
        if (!availValid) {
          return {
            rowNumber: idx + 2,
            name,
            category: matchedCat,
            price: priceNum,
            available,
            description,
            image,
            prepTime,
            status: "invalid",
            reason: `Invalid availability "${rawAvail}"`,
          };
        }

        const key = name.toLowerCase();
        if (existingNames.has(key) || seenInCsv.has(key)) {
          return {
            rowNumber: idx + 2,
            name,
            category: matchedCat,
            price: priceNum,
            available,
            description,
            image,
            prepTime,
            status: "duplicate",
            reason: existingNames.has(key) ? "Already exists in menu" : "Duplicate row in CSV",
          };
        }
        seenInCsv.add(key);

        return {
          rowNumber: idx + 2,
          name,
          category: matchedCat,
          price: priceNum,
          available,
          description: description || `${name} freshly prepared`,
          image,
          prepTime: prepTime || "10 mins",
          status: "valid",
        };
      });

      setRows(parsed);
    };
    reader.readAsText(file);
  };

  const validRows = rows.filter((r) => r.status === "valid");
  const duplicateRows = rows.filter((r) => r.status === "duplicate");
  const invalidRows = rows.filter((r) => r.status === "invalid");

  const handleConfirmImport = async () => {
    if (isImporting || validRows.length === 0) return;
    setIsImporting(true);

    let added = 0;
    let failed = 0;

    for (const row of validRows) {
      try {
        await onImportItem({
          canteenId,
          name: row.name,
          category: row.category as FoodCategory,
          price: row.price,
          available: row.available,
          description: row.description,
          image: row.image,
          prepTime: row.prepTime,
          isVeg: true,
        });
        added += 1;
        await new Promise((r) => setTimeout(r, 2));
      } catch {
        failed += 1;
      }
    }

    setResult({
      total: rows.length,
      added,
      skippedDuplicates: duplicateRows.length,
      invalid: invalidRows.length,
      failed,
    });
    setIsImporting(false);
    if (added > 0) {
      toast.success(`Imported ${added} menu item${added === 1 ? "" : "s"}.`);
    }
    if (failed > 0) {
      toast.error(`${failed} item${failed === 1 ? "" : "s"} failed to import.`);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="max-w-2xl rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <FileSpreadsheet className="size-4 text-primary" />
            Bulk Menu Upload (CSV)
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 p-3">
            <span className="text-muted-foreground">
              Download the sample CSV template with supported columns and categories.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="size-3.5" />
              Download Template
            </Button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-card p-5 text-center hover:border-primary/50">
            <Upload className="size-5 text-muted-foreground" />
            <span className="font-semibold text-foreground">
              {fileName || "Click to select a .csv file"}
            </span>
            <span className="text-[11px] text-muted-foreground">
              Required: name, category, price. Optional: available, description, image, prepTime
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              disabled={isImporting}
              className="hidden"
            />
          </label>

          {rows.length > 0 && !result && (
            <>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-lg border border-border p-2">
                  <div className="text-[10px] text-muted-foreground uppercase">Total</div>
                  <div className="text-sm font-bold">{rows.length}</div>
                </div>
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2">
                  <div className="text-[10px] text-emerald-600 uppercase">Valid</div>
                  <div className="text-sm font-bold text-emerald-600">{validRows.length}</div>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2">
                  <div className="text-[10px] text-amber-600 uppercase">Duplicates</div>
                  <div className="text-sm font-bold text-amber-600">{duplicateRows.length}</div>
                </div>
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2">
                  <div className="text-[10px] text-rose-600 uppercase">Invalid</div>
                  <div className="text-sm font-bold text-rose-600">{invalidRows.length}</div>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto rounded-xl border border-border">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-muted/50 text-muted-foreground uppercase">
                    <tr>
                      <th className="p-2">Row</th>
                      <th className="p-2">Name</th>
                      <th className="p-2">Category</th>
                      <th className="p-2">Price</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.rowNumber} className="border-t border-border/60">
                        <td className="p-2">{r.rowNumber}</td>
                        <td className="p-2 font-medium">{r.name}</td>
                        <td className="p-2">{r.category}</td>
                        <td className="p-2">₹{r.price}</td>
                        <td className="p-2">
                          {r.status === "valid" ? (
                            <span className="text-emerald-600 font-semibold">Valid</span>
                          ) : (
                            <span className="text-rose-600 font-semibold">
                              {r.status === "duplicate" ? "Duplicate" : "Invalid"}: {r.reason}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {result && (
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-foreground">
                <CheckCircle2 className="size-4 text-emerald-600" />
                Import Summary
              </div>
              <p>Total rows processed: {result.total}</p>
              <p className="text-emerald-600">Successfully added: {result.added}</p>
              <p className="text-amber-600">Skipped duplicates: {result.skippedDuplicates}</p>
              <p className="text-rose-600">Invalid: {result.invalid} | Failed: {result.failed}</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={isImporting}>
              {result ? "Close" : "Cancel"}
            </Button>
            {!result && (
              <Button
                type="button"
                size="sm"
                disabled={isImporting || validRows.length === 0}
                onClick={handleConfirmImport}
              >
                {isImporting ? "Importing..." : `Import ${validRows.length} Valid Items`}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
