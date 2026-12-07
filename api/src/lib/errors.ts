import { CalledError } from "@called/core";

export { CalledError };

export const err = {
  bad: (code: string, message: string) => new CalledError(code, message, 400),
  unauth: (message = "Sign in required") => new CalledError("UNAUTHORIZED", message, 401),
  forbidden: (message = "Forbidden") => new CalledError("FORBIDDEN", message, 403),
  notFound: (what = "Resource") => new CalledError("NOT_FOUND", `${what} not found`, 404),
  conflict: (code: string, message: string) => new CalledError(code, message, 409),
  unavailable: (code: string, message: string) => new CalledError(code, message, 503),
};
