import { v4 as uuidv4 } from 'uuid';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FlowchartStep {
    processFlow: string;
    responsiblePerson: string;
    documentOutput: string;
    decision: string;
}

export interface FlowchartPhase {
    phaseName: string;
    steps: FlowchartStep[];
}

/**
 * One "section" in the output.
 * hasMainTitle=true  → render a blue main-title banner + a blue sub-category banner
 * hasMainTitle=false → render only a blue sub-category banner (no main title)
 */
export interface FlowchartSection {
    mainTitle?: string;
    subCategoryTitle: string;
    hasMainTitle: boolean;
    phases: FlowchartPhase[];
}

export interface FlowchartDocument {
    sections: FlowchartSection[];
}

// ---------------------------------------------------------------------------
// Helpers shared with validator
// ---------------------------------------------------------------------------

function isHeaderRowLocal(row: any[]): boolean {
    const nonEmpty = row.filter((c) => c !== undefined && c !== null && c !== "");
    if (nonEmpty.length < 3) return false;
    const lower = nonEmpty.map((c) => c?.toString().toLowerCase() ?? "");
    return lower.some((h) => h.includes("phase")) && lower.some((h) => h.includes("process flow"));
}

function isTitleRowLocal(row: any[]): boolean {
    const nonEmpty = row.filter((c) => c !== undefined && c !== null && c !== "");
    return nonEmpty.length === 1 && !isHeaderRowLocal(row);
}

function isEmptyLocal(row: any[]): boolean {
    return !row || row.every((c) => c === undefined || c === null || c === "");
}

// ---------------------------------------------------------------------------
// 1. Excel → FlowchartDocument parser
// ---------------------------------------------------------------------------

export function parseExcelToDocument(rows: any[][]): FlowchartDocument {
    const doc: FlowchartDocument = { sections: [] };

    if (!rows || rows.length === 0) return doc;

    let i = 0;
    let defaultColMap = { phase: 0, flow: 1, resp: 2, doc: 3, dec: 4 };

    while (i < rows.length) {
        // Skip empty rows between blocks
        if (isEmptyLocal(rows[i])) { i++; continue; }

        // ── Collect title rows (allow blank rows between them) ───────────────
        const titleRows: string[] = [];
        while (i < rows.length) {
            if (isEmptyLocal(rows[i])) {
                // Peek past blanks – if another title row follows, keep collecting
                let peek = i + 1;
                while (peek < rows.length && isEmptyLocal(rows[peek])) peek++;
                if (peek < rows.length && isTitleRowLocal(rows[peek]) && !isHeaderRowLocal(rows[peek])) {
                    i++;
                    continue;
                }
                break;
            }
            if (isHeaderRowLocal(rows[i]) || !isTitleRowLocal(rows[i])) break;
            const cell = rows[i].find((c: any) => c !== undefined && c !== null && c !== "");
            titleRows.push(cell?.toString().trim() ?? "");
            i++;
        }

        // Skip blank rows between title and header
        while (i < rows.length && isEmptyLocal(rows[i])) i++;

        // ── Expect a column-header row ──────────────────────────────────────
        if (i >= rows.length || !isHeaderRowLocal(rows[i])) {
            // Nothing useful here – skip
            if (!isEmptyLocal(rows[i] || [])) i++;
            continue;
        }

        // Need at least 1 title row to form a section
        if (titleRows.length === 0) { i++; continue; }

        // Resolve main/sub title
        let mainTitle: string | undefined;
        let subCategoryTitle: string;
        let hasMainTitle = false;

        if (titleRows.length === 1) {
            subCategoryTitle = titleRows[0];
        } else {
            mainTitle = titleRows[0];
            subCategoryTitle = titleRows[titleRows.length - 1];
            hasMainTitle = true;
        }

        // ── Build column map from the header row ────────────────────────────
        const colMap = { ...defaultColMap };
        const headerRow = rows[i];
        const headers = headerRow.map((c: any) => c?.toString().toLowerCase() ?? "");
        const pi = headers.findIndex((h: string) => h.includes("phase"));
        const fi = headers.findIndex((h: string) => h.includes("process flow"));
        const ri = headers.findIndex((h: string) => h.includes("responsible person"));
        const di = headers.findIndex((h: string) => h.includes("document") || h.includes("output"));
        const deci = headers.findIndex((h: string) => h.includes("decision"));
        if (pi !== -1) colMap.phase = pi;
        if (fi !== -1) colMap.flow = fi;
        if (ri !== -1) colMap.resp = ri;
        if (di !== -1) colMap.doc = di;
        if (deci !== -1) colMap.dec = deci;
        i++; // move past header row

        // ── Consume data rows ───────────────────────────────────────────────
        const section: FlowchartSection = { mainTitle, subCategoryTitle, hasMainTitle, phases: [] };
        let currentPhase: FlowchartPhase | null = null;

        while (i < rows.length) {
            const row = rows[i] || [];
            // Stop on empty row or next title/header block
            if (isEmptyLocal(row)) { i++; break; }
            if (isTitleRowLocal(row) || isHeaderRowLocal(row)) break;

            const nonEmpty = row.filter((c: any) => c !== undefined && c !== null && c !== "");
            if (nonEmpty.length >= 2) {
                const phaseName = row[colMap.phase]?.toString().trim();
                const processFlow = row[colMap.flow]?.toString().trim();
                const responsiblePerson = row[colMap.resp]?.toString().trim() ?? "";
                const documentOutput = row[colMap.doc]?.toString().trim() ?? "";
                const decision = row[colMap.dec]?.toString().trim() ?? "";

                if (phaseName && processFlow) {
                    if (!currentPhase || currentPhase.phaseName !== phaseName) {
                        currentPhase = { phaseName, steps: [] };
                        section.phases.push(currentPhase);
                    }
                    currentPhase.steps.push({ processFlow, responsiblePerson, documentOutput, decision });
                }
            }
            i++;
        }

        if (section.phases.length > 0) {
            doc.sections.push(section);
        }
    }

    return doc;
}

// ---------------------------------------------------------------------------
// 2. XML helpers
// ---------------------------------------------------------------------------

function escapeXml(unsafe: string): string {
    if (!unsafe) return "";
    return unsafe.replace(/[<>&'"]/g, (c) => {
        switch (c) {
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '&': return '&amp;';
            case "'": return '&apos;';
            case '"': return '&quot;';
            default:  return c;
        }
    });
}

/** Build a bullet list safe for an XML attribute (html=1 cell). */
function formatList(items: string[], prefix = "• "): string {
    if (items.length === 0) return "";
    return items.map((item) => escapeXml(`${prefix}${item}`)).join("&lt;br&gt;");
}

/** Build the decision text safe for an XML attribute (html=1 cell). */
function formatDecision(decisions: string[]): string {
    if (decisions.length === 0) return "";
    return decisions
        .map(
            (d) =>
                `&#x25C7; ${escapeXml(d)}&lt;br&gt;&lt;br&gt;` +
                `&lt;font color=&apos;#008000&apos;&gt;Yes&lt;/font&gt; &#x2192; Proceed&lt;br&gt;` +
                `&lt;font color=&apos;#ff0000&apos;&gt;No&lt;/font&gt; &#x2192; Review`
        )
        .join("&lt;br&gt;&lt;br&gt;");
}

// ---------------------------------------------------------------------------
// 3. Draw.io XML generator
// ---------------------------------------------------------------------------

const LAYOUT = {
    totalWidth: 1400,
    cols: {
        phase: { x: 0,    w: 140 },
        flow:  { x: 140,  w: 440 },
        resp:  { x: 580,  w: 240 },
        docs:  { x: 820,  w: 330 },
        dec:   { x: 1150, w: 250 },
    },
    mainTitleH:  60,
    sectionH:    36,
    colHeaderH:  36,
    stepW:       330,
    stepH:       32,
    stepGap:     12,
    phasePadding: 14,
    sectionGap:  20,
};

export function generateDrawioXml(doc: FlowchartDocument): string {
    const COLS_DEF = [
        { label: "PHASE",              ...LAYOUT.cols.phase },
        { label: "PROCESS FLOW",       ...LAYOUT.cols.flow  },
        { label: "RESPONSIBLE PERSON", ...LAYOUT.cols.resp  },
        { label: "DOCUMENT / OUTPUT",  ...LAYOUT.cols.docs  },
        { label: "DECISION",           ...LAYOUT.cols.dec   },
    ];

    // Diagram name = first mainTitle if any, else first subCategoryTitle
    const diagramName =
        doc.sections.find((s) => s.hasMainTitle)?.mainTitle ??
        doc.sections[0]?.subCategoryTitle ??
        "PROCESS FLOW";

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="app.diagrams.net" modified="${new Date().toISOString()}" agent="QPConverter" version="24.7.17" type="device">
  <diagram id="${uuidv4().replace(/-/g, "")}" name="${escapeXml(diagramName)}">
    <mxGraphModel dx="1400" dy="2000" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1400" pageHeight="2000" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
`;

    let currentY = 0;
    let cellSeq = 0; // monotonic counter for unique IDs
    const uid = () => `c${cellSeq++}`;

    const addCell = (
        id: string,
        value: string,
        style: string,
        x: number,
        y: number,
        w: number,
        h: number,
        extra = ""
    ) => {
        xml += `        <mxCell id="${id}" value="${value}" style="${style}" parent="1" vertex="1"${extra}><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>\n`;
    };

    const addEdge = (id: string, source: string, target: string) => {
        xml += `        <mxCell id="${id}" value="" style="endArrow=block;html=1;rounded=0;strokeColor=#000000;" parent="1" edge="1" source="${source}" target="${target}"><mxGeometry relative="1" as="geometry"/></mxCell>\n`;
    };

    doc.sections.forEach((section, sIdx) => {
        // ── Optional main-title banner ──────────────────────────────────────
        if (section.hasMainTitle && section.mainTitle) {
            const titleStyle =
                "rounded=1;whiteSpace=wrap;html=1;fillColor=#002060;strokeColor=#002060;" +
                "fontColor=#ffffff;fontStyle=1;fontSize=26;align=center;verticalAlign=middle;";
            addCell(uid(), escapeXml(section.mainTitle), titleStyle, 0, currentY, LAYOUT.totalWidth, LAYOUT.mainTitleH);
            currentY += LAYOUT.mainTitleH + 10;
        }

        // ── Sub-category banner ─────────────────────────────────────────────
        const secStyle =
            "rounded=0;whiteSpace=wrap;html=1;fillColor=#002060;strokeColor=#002060;" +
            "fontColor=#ffffff;fontStyle=1;fontSize=18;align=center;verticalAlign=middle;";
        addCell(uid(), escapeXml(section.subCategoryTitle), secStyle, 0, currentY, LAYOUT.totalWidth, LAYOUT.sectionH);
        currentY += LAYOUT.sectionH;

        // ── Column-header row ───────────────────────────────────────────────
        const hdrStyle =
            "rounded=0;whiteSpace=wrap;html=1;fillColor=#002060;strokeColor=#ffffff;" +
            "fontColor=#ffffff;fontStyle=1;fontSize=14;align=center;verticalAlign=middle;";
        COLS_DEF.forEach((col) => {
            addCell(uid(), col.label, hdrStyle, col.x, currentY, col.w, LAYOUT.colHeaderH);
        });
        currentY += LAYOUT.colHeaderH;

        // ── Phases ──────────────────────────────────────────────────────────
        section.phases.forEach((phase, pIdx) => {
            const roles     = Array.from(new Set(phase.steps.map((s) => s.responsiblePerson).filter(Boolean)));
            const docs      = Array.from(new Set(phase.steps.flatMap((s) => s.documentOutput.split(",").map((d) => d.trim())).filter(Boolean)));
            const decisions = Array.from(new Set(phase.steps.map((s) => s.decision).filter(Boolean)));

            // Build step list with START on first phase, END on last
            const isFirst = pIdx === 0;
            const isLast  = pIdx === section.phases.length - 1;

            const displaySteps: { text: string; kind: "start" | "end" | "process" }[] = [];
            if (isFirst) displaySteps.push({ text: "START", kind: "start" });
            phase.steps.forEach((s) => displaySteps.push({ text: s.processFlow, kind: "process" }));
            if (isLast) displaySteps.push({ text: "END", kind: "end" });

            const M = displaySteps.length;
            const phaseH = 2 * LAYOUT.phasePadding + M * LAYOUT.stepH + (M - 1) * LAYOUT.stepGap;

            // Phase name cell
            const phaseStyle =
                "rounded=0;whiteSpace=wrap;html=1;fillColor=#eef5ff;strokeColor=#b7c9e8;" +
                "fontStyle=1;fontSize=14;align=center;verticalAlign=middle;";
            addCell(uid(), escapeXml(phase.phaseName), phaseStyle, LAYOUT.cols.phase.x, currentY, LAYOUT.cols.phase.w, phaseH);

            // Responsible person cell
            const cellStyle =
                "rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#b7c9e8;" +
                "fontSize=12;align=left;verticalAlign=middle;spacingLeft=8;";
            addCell(uid(), formatList(roles, "• "), cellStyle, LAYOUT.cols.resp.x, currentY, LAYOUT.cols.resp.w, phaseH);

            // Documents cell
            addCell(uid(), formatList(docs, "📄 "), cellStyle, LAYOUT.cols.docs.x, currentY, LAYOUT.cols.docs.w, phaseH);

            // Decision cell
            const decStyle =
                "rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#b7c9e8;" +
                "fontSize=12;align=center;verticalAlign=middle;";
            addCell(uid(), formatDecision(decisions), decStyle, LAYOUT.cols.dec.x, currentY, LAYOUT.cols.dec.w, phaseH);

            // Process-flow step pills
            const stepX = LAYOUT.cols.flow.x + (LAYOUT.cols.flow.w - LAYOUT.stepW) / 2;
            let stepY = currentY + LAYOUT.phasePadding;
            let prevId: string | null = null;

            displaySteps.forEach((step) => {
                const thisId = uid();
                const stepStyle =
                    step.kind !== "process"
                        ? "rounded=1;whiteSpace=wrap;html=1;fillColor=#dff2d8;strokeColor=#2e7d32;fontStyle=1;fontSize=12;align=center;verticalAlign=middle;"
                        : "rounded=1;whiteSpace=wrap;html=1;fillColor=#eaf2ff;strokeColor=#2b66c3;fontSize=11;align=center;verticalAlign=middle;";
                addCell(thisId, escapeXml(step.text), stepStyle, stepX, stepY, LAYOUT.stepW, LAYOUT.stepH);
                if (prevId) addEdge(uid(), prevId, thisId);
                prevId = thisId;
                stepY += LAYOUT.stepH + LAYOUT.stepGap;
            });

            currentY += phaseH;
        });

        currentY += LAYOUT.sectionGap;
    });

    // Legend
    const legendValue = escapeXml(
        "LEGEND:  ⬭ Start / End     ▭ Process Step     ◇ Decision     📄 Document / Output     → Flow Direction"
    );
    xml += `        <mxCell id="${uid()}" value="${legendValue}" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#ffffff;fontSize=13;align=left;verticalAlign=middle;" parent="1" vertex="1"><mxGeometry x="0" y="${currentY}" width="${LAYOUT.totalWidth}" height="38" as="geometry"/></mxCell>\n`;

    xml += `      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;

    return xml;
}
