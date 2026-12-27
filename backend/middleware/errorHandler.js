/** Unknown /api route */
export const notFound = (req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
};

/** Last-resort error handler. Never leaks stack traces to the browser. */
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  // Malformed JSON body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large.' });
  }
  // CORS rejection
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }

  // Errors we raised on purpose (HttpError): safe to show the message
  if (err.expose) {
    return res.status(err.status || 400).json({ error: err.message });
  }

  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
};
