import { AccessError, RepositoryError } from '../errors';

export type Outcome = {
	severity: 'error' | 'warn';
	message: string;
	field?: string;
	code?: string;
	retryable?: boolean;
	recovering?: boolean;
	diagnostics?: Record<string, unknown>;
};

type ZodIssue = { path: Array<string | number>; message: string };

function buildDiagnostics(err: unknown): Record<string, unknown> {
	if (err instanceof Error) {
		const chain: string[] = [err.message];
		let cause: unknown = err.cause;
		while (cause instanceof Error) {
			chain.push(cause.message);
			cause = cause.cause;
		}
		if (cause !== undefined) chain.push(String(cause));
		return { type: err.constructor.name, chain };
	}
	return { raw: String(err) };
}

export function isZodLikeError(err: unknown): err is { issues: ZodIssue[] } {
	return typeof err === 'object' && err !== null && 'issues' in err && Array.isArray((err as Record<string, unknown>).issues);
}

export function outcomesFromError(err: unknown, fallbackMessage: string, verboseErrors: boolean): Outcome[] {
	if (isZodLikeError(err)) {
		return err.issues.map(issue => ({
			severity: 'error' as const,
			message: issue.message,
			...(issue.path.length > 0 ? { field: issue.path.map(String).join('.') } : {}),
			code: 'VALIDATION',
		}));
	}
	if (err instanceof AccessError) {
		return [{ severity: 'error', message: err.message, code: 'ACCESS_DENIED' }];
	}
	if (err instanceof RepositoryError && err.code < 500) {
		return [{ severity: 'error', message: err.message, code: err.name.toUpperCase() }];
	}

	const outcome: Outcome = {
		severity: 'error',
		message: fallbackMessage,
		code: 'INTERNAL_ERROR',
		...(verboseErrors ? { diagnostics: buildDiagnostics(err) } : {}),
	};
	return [outcome];
}
