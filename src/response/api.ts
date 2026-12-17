import { AccessError, RepositoryError } from '../errors';
import type { Outcome } from './shared';
import { isZodLikeError, outcomesFromError } from './shared';

export function apiSuccess<T>(data: T, status = 200): Response {
	return Response.json({ data }, { status });
}

export function apiPartial<T>(data: T, outcomes: Outcome[], status = 200): Response {
	return Response.json({ data, outcomes }, { status });
}

export function apiFailure(err: unknown, fallbackMessage: string, verboseErrors: boolean): Response {
	const outcomes = outcomesFromError(err, fallbackMessage, verboseErrors);

	let status = 500;
	if (isZodLikeError(err)) {
		status = 400;
	} else if (err instanceof AccessError) {
		status = err.code;
	} else if (err instanceof RepositoryError && err.code < 500) {
		status = err.code;
	}

	return Response.json({ outcomes }, { status });
}
