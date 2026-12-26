import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

export const notFound: RequestHandler = () => {
  throw new ApiError(404, "NOT_FOUND", "Not found.");
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const send = (status: number, code: string, message: string, extra = {}) =>
    void res.status(status).json({ error: { code, message, ...extra } });

  if (err instanceof ApiError) return send(err.status, err.code, err.message, err.extra);
  if (err instanceof ZodError) {
    const fields = err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    return send(422, "INVALID_INPUT", "Some fields are not valid.", { fields });
  }
  // The last guard against two people booking the same machine at the same moment.
  if (String(err?.message).includes("slots_no_overlap")) {
    return send(409, "RESOURCE_BUSY", "A machine or operator was just booked for this time. Choose again.");
  }
  if (err?.code === "P2002") return send(409, "ALREADY_EXISTS", "Already in use. Check the phone number, email or name.");
  if (err?.type === "entity.parse.failed") return send(400, "BAD_JSON", "The request is not valid JSON.");
  if (err?.type === "entity.too.large") return send(413, "TOO_LARGE", "The request is too large.");
  console.error(err);
  return send(500, "SERVER_ERROR", "Something went wrong. Please try again.");
};
