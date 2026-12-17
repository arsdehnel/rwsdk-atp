import type { Outcome } from './shared';
import { outcomesFromError } from './shared';

export type ActionState<T> = { data: T; outcomes?: Outcome[] } | { outcomes: Outcome[] };

export function actionSuccess<T>(data: T): ActionState<T> {
	return { data };
}

export function actionPartial<T>(data: T, outcomes: Outcome[]): ActionState<T> {
	return { data, outcomes };
}

export function actionFailure<T>(outcomes: Outcome[]): ActionState<T>;
export function actionFailure<T>(err: unknown, fallbackMessage: string, verboseErrors: boolean): ActionState<T>;
export function actionFailure<T>(
	outcomesOrErr: Outcome[] | unknown,
	fallbackMessage?: string,
	verboseErrors?: boolean,
): ActionState<T> {
	if (Array.isArray(outcomesOrErr)) {
		return { outcomes: outcomesOrErr as Outcome[] };
	}
	return { outcomes: outcomesFromError(outcomesOrErr, fallbackMessage ?? 'An error occurred', verboseErrors ?? false) };
}
