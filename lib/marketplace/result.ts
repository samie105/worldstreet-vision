import { z } from "zod"

export type ActionResult<T = true> = { success: true; data: T } | { success: false; error: string }

export function ok<T>(data: T): ActionResult<T> {
  return { success: true, data }
}

export function fail<T = never>(error: string): ActionResult<T> {
  return { success: false, error }
}

export function actionError<T = never>(error: unknown, scope: string): ActionResult<T> {
  if (error instanceof z.ZodError) {
    return fail(error.errors.map((e) => e.message).join(", "))
  }
  if (error instanceof Error) {
    if (error.name === "UnauthorizedError") return fail("Please sign in first.")
    if (error.name === "ForbiddenError") return fail("You don't have access to do that.")
    console.error(`[vision/${scope}]`, error)
    return fail(error.message || "Something went wrong.")
  }
  return fail("Something went wrong.")
}

/** Unique-enough reference for one money movement. */
export function newRef(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}
