export class AppError extends Error {
    public code?: string;

    constructor(
        public readonly statusCode: number,
        message: string,
        public readonly errors?: Record<string, string>,
    ) {
        super(message);
        this.name = 'AppError';
    }

    withCode(code: string): this {
        this.code = code;
        return this;
    }

    static badRequest(message: string, errors?: Record<string, string>) { return new AppError(400, message, errors); }
    static unauthorized(message: string) { return new AppError(401, message); }
    static forbidden(message: string) { return new AppError(403, message); }
    static notFound(message: string) { return new AppError(404, message); }
    static conflict(message: string) { return new AppError(409, message); }
    static unprocessable(message: string) { return new AppError(422, message); }
}
