import { z } from "zod";
import { HttpError } from "@/errors";

/**
 * Validates input against a schema and returns the parsed value. On failure it throws a 400
 * `validation_error` whose details list the problem with each field.
 */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(
      400,
      "Some fields are invalid",
      "validation_error",
      z.flattenError(result.error),
    );
  }
  return result.data;
}
