import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { DomainError, payloadTooLarge } from "@/domain/errors";

const MAX_JSON_BODY_BYTES = 64 * 1024;

async function readBodyWithinLimit(request: Request): Promise<string> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      await reader.cancel();
      throw payloadTooLarge("Request body exceeds the 64 KiB limit.");
    }
    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function parseJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  const declaredLength = Number.parseInt(request.headers.get("content-length") ?? "", 10);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_JSON_BODY_BYTES) {
    throw payloadTooLarge("Request body exceeds the 64 KiB limit.");
  }

  const text = await readBodyWithinLimit(request);

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new DomainError("VALIDATION_ERROR", "Request body must contain valid JSON.", 400);
  }
  return schema.parse(value);
}

export function jsonError(error: unknown) {
  const requestId = randomUUID();
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "request";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Request validation failed.", requestId, fieldErrors, retryable: false } }, { status: 400 });
  }
  if (error instanceof DomainError) {
    return NextResponse.json({ error: { code: error.code, message: error.message, requestId, retryable: error.retryable } }, { status: error.status });
  }
  console.error("StadiumOps server request failed", { requestId, error: error instanceof Error ? error.message : "Unknown error" });
  return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "The operation could not be completed.", requestId, retryable: false } }, { status: 500 });
}
