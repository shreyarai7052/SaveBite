export class AppError extends Error {
  constructor(statusCode, message, details = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }
}

export function errorHandler(err, _req, res, _next) {
  // Zod validation error
  if (err?.name === 'ZodError') {
    return res.status(400).json({
      error: 'Please check your input and try again.',
      details: err.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  // PostgreSQL unique violation
  if (err?.code === '23505') {
    return res.status(409).json({
      error: 'A record with this value already exists.',
    });
  }

  // PostgreSQL invalid UUID syntax
  if (err?.code === '22P02') {
    return res.status(400).json({
      error: 'Invalid identifier format.',
    });
  }

  const statusCode = err.statusCode || 500;
  const message =
    err.isOperational || statusCode < 500
      ? err.message
      : 'Something went wrong. Please try again.';

  if (statusCode >= 500) {
    console.error('[ServerError]', err);
  }

  return res.status(statusCode).json({
    error: message,
    ...(err.details ? { details: err.details } : {}),
  });
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Route not found.' });
}
