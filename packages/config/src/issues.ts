import type { z } from "zod";
import type { Issue } from "./result";

export function toIssues(error: z.ZodError, base = ""): Issue[] {
  return error.issues.map((issue) => ({
    path: issue.path.reduce<string>(
      (path, part) => (typeof part === "number" ? `${path}[${part}]` : path ? `${path}.${String(part)}` : String(part)),
      base,
    ),
    code: issue.code === "custom" ? String(issue.params?.code ?? "custom") : issue.code,
    message: issue.message,
  }));
}
