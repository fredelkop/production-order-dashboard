import { AppError } from '../errors.js';

export function validateRequest(schemas) {
  return (req, res, next) => {
    const errors = [];
    const valid = {};

    for (const [part, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) valid[part] = result.data;
      else {
        for (const issue of result.error.issues) {
          errors.push({ field: issue.path.join('.') || part, message: issue.message });
        }
      }
    }

    if (errors.length)
      return next(new AppError(400, 'The request contains invalid values', { errors }));
    req.valid = { ...req.valid, ...valid };
    next();
  };
}
