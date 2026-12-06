import { BadRequestError } from '../utils/errors.js';
export function validateBody(schema) {
    return (req, _res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            next(new BadRequestError('Validation failed', result.error.issues.map((issue) => ({
                path: issue.path.join('.'),
                message: issue.message,
            }))));
            return;
        }
        req.body = result.data;
        next();
    };
}
