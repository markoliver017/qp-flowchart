import { ExcelConverter } from "@/components/shared/excel-converter";

export const metadata = {
    title: "Excel to Draw.io Converter",
    description: "Convert standardized Excel flowchart structures to beautiful Draw.io diagrams.",
};

export default function ConverterPage() {
    return (
        <div className="min-h-screen py-12 md:py-24 section-padding bg-soft theme-base">
            <div className="container mx-auto container-padding space-y-12">
                <div className="text-center space-y-4 max-w-2xl mx-auto">
                    <h1 className="h1 text-blue-900 dark:text-blue-400">Flowchart Converter</h1>
                    <p className="text-lead">
                        Instantly transform your standardized Excel process definitions into fully structured, visually appealing Draw.io XML diagrams.
                    </p>
                </div>
                
                <ExcelConverter />

                <div className="max-w-4xl mx-auto mt-16 p-8 bg-base border rounded-xl shadow-sm space-y-6">
                    <h2 className="h3 text-slate-800 dark:text-slate-200 border-b pb-4">Standard Template Guidelines</h2>
                    
                    <div className="grid md:grid-cols-2 gap-8 text-body text-muted-foreground">
                        <div className="space-y-4">
                            <h3 className="font-semibold text-slate-900 dark:text-slate-100">1. Main Process Title</h3>
                            <p>
                                The very top of your Excel sheet should have a single non-empty cell containing the overarching title (e.g., <code className="bg-muted px-1.5 py-0.5 rounded text-primary">ADMISSION PROCESS FLOW</code>).
                            </p>
                        </div>
                        
                        <div className="space-y-4">
                            <h3 className="font-semibold text-slate-900 dark:text-slate-100">2. Sub-Category Flowcharts</h3>
                            <p>
                                Sub-categories are identified by a single non-empty cell in a row (e.g., <code className="bg-muted px-1.5 py-0.5 rounded text-primary">A. DIRECT ADMISSION – PAY PATIENT PROCESS FLOW</code>).
                            </p>
                        </div>

                        <div className="space-y-4">
                            <h3 className="font-semibold text-slate-900 dark:text-slate-100">3. Standard Column Headers</h3>
                            <p>
                                Immediately beneath each sub-category title, the following 5 columns must be present:
                            </p>
                            <ul className="list-disc list-inside space-y-1 ml-2">
                                <li>Phase</li>
                                <li>Process Flow</li>
                                <li>Responsible Person</li>
                                <li>Document / Output</li>
                                <li>Decision</li>
                            </ul>
                        </div>
                        
                        <div className="space-y-4">
                            <h3 className="font-semibold text-slate-900 dark:text-slate-100">4. Repeated Phases</h3>
                            <p>
                                For a Phase containing multiple steps (e.g. 3 Process Flow steps), duplicate the Phase name across the 3 rows. The converter will automatically group them into a single dynamic swimlane block!
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
