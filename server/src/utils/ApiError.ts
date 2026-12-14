export interface FieldErrorItem {
  field: string;
  message: string;
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly errors?: FieldErrorItem[];
  public readonly isOperational = true;

  constructor(
    statusCode: number,
    message: string,
    code = 'ERROR',
    errors?: FieldErrorItem[]
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}
