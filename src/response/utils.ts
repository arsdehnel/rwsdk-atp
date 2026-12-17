import type { ActionState } from './actions';

export function toFormErrors<T>(state: ActionState<T>): { form?: string; fields: Record<string, string> } | undefined {
	if ('data' in state) return undefined;

	const errorOutcomes = state.outcomes.filter(o => o.severity === 'error');
	if (errorOutcomes.length === 0) return undefined;

	const formErrors = errorOutcomes.filter(o => o.field == null).map(o => o.message);
	const fieldErrors = Object.fromEntries(
		errorOutcomes.filter((o): o is typeof o & { field: string } => o.field != null).map(o => [o.field, o.message]),
	);

	return {
		...(formErrors.length > 0 ? { form: formErrors.join(', ') } : {}),
		fields: fieldErrors,
	};
}
