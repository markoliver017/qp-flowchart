"use client";

import React, { useState, useRef } from "react";
import { read, utils } from "xlsx";
import { validateExcelStructure, ValidationResult } from "@/lib/utils/excel-validator";
import { parseExcelToDocument, generateDrawioXml } from "@/lib/utils/drawio-generator";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, FileUp, Download, AlertTriangle, CheckCircle2, FileX, Layers } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

export function ExcelConverter() {
    const [file, setFile] = useState<File | null>(null);
    const [rows, setRows] = useState<any[][]>([]);
    const [validation, setValidation] = useState<ValidationResult | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFile = async (selectedFile: File) => {
        if (!selectedFile.name.endsWith(".xlsx")) {
            toast.error("Invalid file type. Please upload an .xlsx file.");
            return;
        }

        setFile(selectedFile);

        try {
            const buffer = await selectedFile.arrayBuffer();
            const workbook = read(buffer, { type: "array" });
            const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData = utils.sheet_to_json<any[]>(firstSheet, { header: 1, blankrows: true });

            setRows(jsonData);
            const validationResult = validateExcelStructure(jsonData);
            setValidation(validationResult);

            if (validationResult.isValid) {
                toast.success("Excel file validated successfully!");
            } else {
                toast.error("Structural errors detected. See details below.");
            }
        } catch (error) {
            console.error("Error reading excel file:", error);
            toast.error("Failed to read the Excel file.");
        }
    };

    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFile(e.dataTransfer.files[0]);
        }
    };

    const handleDownloadDrawio = () => {
        if (!validation?.isValid || rows.length === 0) return;

        try {
            const parsedDoc = parseExcelToDocument(rows);
            const xml = generateDrawioXml(parsedDoc);

            const blob = new Blob([xml], { type: "application/xml" });
            const url = URL.createObjectURL(blob);

            const a = document.createElement("a");
            a.href = url;
            a.download = `${file?.name.replace(".xlsx", "") || "flowchart"}.drawio`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            toast.success("Flowchart converted and downloaded!");
        } catch (error) {
            console.error("Error generating drawio:", error);
            toast.error("Failed to generate the flowchart.");
        }
    };

    const handleReset = () => {
        setFile(null);
        setRows([]);
        setValidation(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    // Build a human-readable summary of detected sections
    const buildSummary = (v: ValidationResult): string => {
        const total = v.sections.length;
        const withMain = v.sections.filter((s) => s.hasMainTitle).length;
        if (total === 0) return "No sections detected.";
        const parts: string[] = [`${total} section${total > 1 ? "s" : ""} detected`];
        if (withMain > 0) parts.push(`${withMain} with a main title`);
        return parts.join(" · ");
    };

    return (
        <div className="w-full max-w-4xl mx-auto space-y-6">
            <Card className="border-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-2xl flex items-center gap-2">
                        <FileUp className="w-6 h-6 text-primary" />
                        Excel to Draw.io Converter
                    </CardTitle>
                    <CardDescription>
                        Upload your standardized flowchart Excel file (.xlsx) to automatically generate a styled Draw.io diagram.
                    </CardDescription>
                </CardHeader>

                <CardContent>
                    {!file ? (
                        <div
                            className={`border-2 border-dashed rounded-xl p-12 text-center transition-colors cursor-pointer ${
                                isDragging
                                    ? "border-primary bg-primary/5"
                                    : "border-muted-foreground/25 hover:border-primary/50"
                            }`}
                            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={onDrop}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <input
                                type="file"
                                ref={fileInputRef}
                                className="hidden"
                                accept=".xlsx"
                                onChange={(e) => e.target.files && handleFile(e.target.files[0])}
                            />
                            <div className="flex flex-col items-center gap-4">
                                <div className="p-4 bg-muted rounded-full">
                                    <Upload className="w-8 h-8 text-muted-foreground" />
                                </div>
                                <div>
                                    <p className="text-lg font-medium">Click or drag Excel file here</p>
                                    <p className="text-sm text-muted-foreground mt-1">Supports standard .xlsx format</p>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            {/* File info row */}
                            <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg border">
                                <div className="flex items-center gap-3">
                                    <FileUp className="w-8 h-8 text-blue-500 shrink-0" />
                                    <div>
                                        <p className="font-medium text-sm">{file.name}</p>
                                        <p className="text-xs text-muted-foreground">
                                            {(file.size / 1024).toFixed(2)} KB
                                        </p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="sm" onClick={handleReset}>
                                    Remove
                                </Button>
                            </div>

                            <AnimatePresence>
                                {validation && (
                                    <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: "auto" }}
                                        exit={{ opacity: 0, height: 0 }}
                                        className="space-y-4 overflow-hidden"
                                    >
                                        {/* Status banner */}
                                        <div
                                            className={`p-4 rounded-lg border flex items-start gap-3 ${
                                                validation.isValid
                                                    ? "bg-green-50/50 border-green-200 dark:bg-green-900/10 dark:border-green-900/30"
                                                    : "bg-red-50/50 border-red-200 dark:bg-red-900/10 dark:border-red-900/30"
                                            }`}
                                        >
                                            {validation.isValid ? (
                                                <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
                                            ) : (
                                                <FileX className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
                                            )}
                                            <div className="min-w-0">
                                                <h4 className={`font-medium ${validation.isValid ? "text-green-800 dark:text-green-400" : "text-red-800 dark:text-red-400"}`}>
                                                    {validation.isValid ? "Valid Flowchart Structure" : "Structural Errors Detected"}
                                                </h4>
                                                <p className="text-sm text-muted-foreground mt-0.5">
                                                    {validation.isValid
                                                        ? buildSummary(validation)
                                                        : "The uploaded file does not conform to the expected template format."}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Detected sections list */}
                                        {validation.isValid && validation.sections.length > 0 && (
                                            <div className="rounded-lg border bg-muted/20 divide-y">
                                                {validation.sections.map((sec, i) => (
                                                    <div key={i} className="flex items-start gap-3 px-4 py-3">
                                                        <Layers className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                                                        <div className="min-w-0">
                                                            {sec.hasMainTitle && sec.mainTitle && (
                                                                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wide truncate">
                                                                    {sec.mainTitle}
                                                                </p>
                                                            )}
                                                            <p className="text-sm font-medium truncate">{sec.subCategoryTitle}</p>
                                                            <p className="text-xs text-muted-foreground">
                                                                {sec.hasMainTitle ? "Main title + Sub-category" : "Sub-category only"}
                                                            </p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {/* Errors & Warnings */}
                                        {(validation.errors.length > 0 || validation.warnings.length > 0) && (
                                            <div className="grid gap-3 sm:grid-cols-2">
                                                {validation.errors.length > 0 && (
                                                    <div className="p-4 rounded-lg border border-red-200 bg-red-50/30 dark:border-red-900/20 dark:bg-red-900/10 space-y-2">
                                                        <h5 className="font-semibold text-sm flex items-center gap-2 text-red-700 dark:text-red-400">
                                                            <AlertTriangle className="w-4 h-4" />
                                                            Errors
                                                        </h5>
                                                        <ul className="list-disc list-inside text-xs text-red-600/80 dark:text-red-400/80 space-y-1">
                                                            {validation.errors.map((err, i) => <li key={i}>{err}</li>)}
                                                        </ul>
                                                    </div>
                                                )}
                                                {validation.warnings.length > 0 && (
                                                    <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/30 dark:border-amber-900/20 dark:bg-amber-900/10 space-y-2">
                                                        <h5 className="font-semibold text-sm flex items-center gap-2 text-amber-700 dark:text-amber-400">
                                                            <AlertTriangle className="w-4 h-4" />
                                                            Warnings
                                                        </h5>
                                                        <ul className="list-disc list-inside text-xs text-amber-600/80 dark:text-amber-400/80 space-y-1">
                                                            {validation.warnings.map((warn, i) => <li key={i}>{warn}</li>)}
                                                        </ul>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    )}
                </CardContent>

                {file && validation && (
                    <CardFooter className="flex justify-end gap-3 border-t bg-muted/20 p-4">
                        <Button variant="outline" onClick={handleReset}>Cancel</Button>
                        <Button
                            onClick={handleDownloadDrawio}
                            disabled={!validation.isValid}
                            className="bg-blue-600 hover:bg-blue-700 text-white"
                        >
                            <Download className="w-4 h-4 mr-2" />
                            Convert to Draw.io
                        </Button>
                    </CardFooter>
                )}
            </Card>
        </div>
    );
}
