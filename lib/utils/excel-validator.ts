// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ValidationResult {
    isValid: boolean;
    mainTitle?: string;
    sections: SectionValidation[];
    errors: string[];
    warnings: string[];
}

export interface SectionValidation {
    mainTitle?: string;          // present only when 2-header mode
    subCategoryTitle: string;    // always present
    hasMainTitle: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HEADER_KEYWORDS = ["phase", "process flow", "responsible person", "document", "output", "decision"];

function isHeaderRow(row: any[]): boolean {
    const nonEmpty = row.filter((c) => c !== undefined && c !== null && c !== "");
    if (nonEmpty.length < 3) return false;
    const lower = nonEmpty.map((c) => c?.toString().toLowerCase() ?? "");
    return lower.some((h) => h.includes("phase")) && lower.some((h) => h.includes("process flow"));
}

function isTitleRow(row: any[]): boolean {
    const nonEmpty = row.filter((c) => c !== undefined && c !== null && c !== "");
    return nonEmpty.length === 1 && !isHeaderRow(row);
}

function isDataRow(row: any[]): boolean {
    const nonEmpty = row.filter((c) => c !== undefined && c !== null && c !== "");
    return nonEmpty.length >= 2 && !isHeaderRow(row);
}

function isEmpty(row: any[]): boolean {
    return !row || row.every((c) => c === undefined || c === null || c === "");
}

// ---------------------------------------------------------------------------
// Block parsing
// A "block" is one logical flowchart unit:
//   - 1 or 2 leading title rows
//   - 1 column-header row
//   - 1+ data rows
// ---------------------------------------------------------------------------

export interface RawBlock {
    mainTitle?: string;
    subCategoryTitle: string;
    hasMainTitle: boolean;
    startRowIndex: number;
}

/**
 * Scans the flat rows and identifies every block boundary.
 * Returns an array of RawBlock descriptors plus any fatal errors.
 */
export function detectBlocks(rows: any[][]): { blocks: RawBlock[]; errors: string[] } {
    const blocks: RawBlock[] = [];
    const errors: string[] = [];

    let i = 0;

    while (i < rows.length) {
        // Skip blank rows between blocks
        if (isEmpty(rows[i])) { i++; continue; }

        const blockStart = i;

        // Collect title rows, allowing blank rows IN BETWEEN title rows.
        // We peek ahead past blanks to decide whether the next non-empty row
        // is still a title row (single cell, not a column-header or data row).
        const titleRows: string[] = [];
        while (i < rows.length) {
            if (isEmpty(rows[i])) {
                // Peek: skip blanks and check what follows
                let peek = i + 1;
                while (peek < rows.length && isEmpty(rows[peek])) peek++;
                // If what follows is another title row, keep collecting
                if (peek < rows.length && isTitleRow(rows[peek]) && !isHeaderRow(rows[peek])) {
                    i++; // skip this blank and continue outer loop to pick up next title
                    continue;
                }
                // Otherwise the blank marks the end of the title block
                break;
            }
            if (isHeaderRow(rows[i]) || !isTitleRow(rows[i])) break;
            const cell = rows[i].find((c: any) => c !== undefined && c !== null && c !== "");
            titleRows.push(cell?.toString().trim() ?? "");
            i++;
        }

        // Skip blank rows between title block and column-header row
        while (i < rows.length && isEmpty(rows[i])) i++;

        // We expect a column-header row next
        if (i >= rows.length || !isHeaderRow(rows[i])) {
            if (titleRows.length > 0) {
                // We found title rows but no header row – this is an error block
                errors.push(
                    `Row ${blockStart + 1}: Found title "${titleRows.join(" / ")}" but no column-header row (Phase, Process Flow, …) followed it.`
                );
                // Try to recover by skipping to the next blank line or header
                while (i < rows.length && !isEmpty(rows[i]) && !isHeaderRow(rows[i])) i++;
            } else if (isDataRow(rows[i])) {
                // Data without any header at all
                errors.push(`Row ${i + 1}: Found data rows with no preceding section title or column header.`);
                while (i < rows.length && !isEmpty(rows[i])) i++;
            } else {
                i++; // Unknown row type, skip
            }
            continue;
        }

        // Require at least 1 title row
        if (titleRows.length === 0) {
            errors.push(`Row ${i + 1}: Column-header row found but no section title preceded it.`);
            // Skip past this header + any data rows
            i++; // skip header
            while (i < rows.length && !isEmpty(rows[i]) && isDataRow(rows[i])) i++;
            continue;
        }

        // Classify: 1 title = sub-category only, 2 titles = main + sub, >2 = warning, use last two
        let mainTitle: string | undefined;
        let subCategoryTitle: string;
        let hasMainTitle = false;

        if (titleRows.length === 1) {
            subCategoryTitle = titleRows[0];
            hasMainTitle = false;
        } else if (titleRows.length === 2) {
            mainTitle = titleRows[0];
            subCategoryTitle = titleRows[1];
            hasMainTitle = true;
        } else {
            // More than 2 – treat first as main, last as sub, warn about extras
            mainTitle = titleRows[0];
            subCategoryTitle = titleRows[titleRows.length - 1];
            hasMainTitle = true;
        }

        blocks.push({ mainTitle, subCategoryTitle, hasMainTitle, startRowIndex: blockStart });

        // Advance past the header row
        i++;

        // Skip the data rows belonging to this block (consumed by the parser later)
        while (i < rows.length && !isEmpty(rows[i]) && isDataRow(rows[i])) i++;
    }

    return { blocks, errors };
}

// ---------------------------------------------------------------------------
// Public: validateExcelStructure
// ---------------------------------------------------------------------------

export function validateExcelStructure(rows: any[][]): ValidationResult {
    const result: ValidationResult = {
        isValid: false,
        sections: [],
        errors: [],
        warnings: [],
    };

    if (!rows || rows.length === 0) {
        result.errors.push("The uploaded Excel sheet is empty.");
        return result;
    }

    const { blocks, errors } = detectBlocks(rows);

    result.errors.push(...errors);

    if (blocks.length === 0 && errors.length === 0) {
        result.errors.push("No flowchart sections were detected. The file appears to contain no recognisable title or data rows.");
    }

    // Set the "main title" on the result to the first block's mainTitle (if any)
    const firstWithMain = blocks.find((b) => b.hasMainTitle);
    if (firstWithMain) {
        result.mainTitle = firstWithMain.mainTitle;
    }

    result.sections = blocks.map((b) => ({
        mainTitle: b.mainTitle,
        subCategoryTitle: b.subCategoryTitle,
        hasMainTitle: b.hasMainTitle,
    }));

    result.isValid = result.errors.length === 0 && blocks.length > 0;
    return result;
}
