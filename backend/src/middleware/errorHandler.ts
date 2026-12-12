import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { AppError } from "../utils/errors.js";

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler(
    (error: FastifyError | Error, request: FastifyRequest, reply: FastifyReply) => {
      const requestId = request.id;

      if (error instanceof AppError) {
        request.log.warn({ errCode: error.code, statusCode: error.statusCode }, error.message);
        return reply.status(error.statusCode).send({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            ...(error.details !== undefined ? { details: error.details } : {})
          },
          meta: { requestId }
        });
      }

      if (error instanceof ZodError) {
        return reply.status(400).send({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed",
            details: error.flatten()
          },
          meta: { requestId }
        });
      }

      const statusCode =
        "statusCode" in error && typeof error.statusCode === "number" ? error.statusCode : 500;

      if (statusCode === 429) {
        return reply.status(429).send({
          success: false,
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many requests, please retry shortly"
          },
          meta: { requestId }
        });
      }

      request.log.error({ err: error }, "Unhandled server error");
      return reply.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).send({
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            process.env.NODE_ENV === "production"
              ? "An unexpected internal error occurred"
              : error.message
        },
        meta: { requestId }
      });
    }
  );
}
