import { createServerFn } from "@tanstack/react-start";

import { runReportAnalysis } from "./analyzer.server";
import { analyzeInputSchema } from "./analyzer/types";

/** AI review of the text read from an uploaded pavement report. */
export const analyzeReportText = createServerFn({ method: "POST" })
  .inputValidator((d) => analyzeInputSchema.parse(d))
  .handler(async ({ data }) => runReportAnalysis(data));
