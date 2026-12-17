import { describe, expect, it } from 'vitest';
import { AccessError } from '../../errors/access-error';
import { InvalidUUIDError, NoRecordFoundError, TooManyRecordsFoundError } from '../../errors/repository-error';
import { actionFailure, actionPartial, actionSuccess, apiFailure, apiPartial, apiSuccess, toFormErrors } from '../index';

// ─── apiSuccess ─────────────────────────────────────────────────────────────

describe('apiSuccess', () => {
	it('returns 200 with data shape by default', async () => {
		const res = apiSuccess({ id: 1 });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ data: { id: 1 } });
	});

	it('respects a custom status', async () => {
		const res = apiSuccess({}, 201);
		expect(res.status).toBe(201);
	});
});

// ─── apiPartial ─────────────────────────────────────────────────────────────

describe('apiPartial', () => {
	it('returns 200 with data and outcomes', async () => {
		const outcomes = [{ severity: 'warn' as const, message: 'ATP sync failed', code: 'ATP_SYNC_FAILED', retryable: true }];
		const res = apiPartial({ id: 1 }, outcomes);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ data: { id: 1 }, outcomes });
	});

	it('respects a custom status', async () => {
		const res = apiPartial({}, [], 207);
		expect(res.status).toBe(207);
	});
});

// ─── apiFailure ─────────────────────────────────────────────────────────────

describe('apiFailure', () => {
	describe('Zod-like errors', () => {
		function makeZodError(issues: Array<{ path: Array<string | number>; message: string }>): Error {
			return Object.assign(new Error('Validation error'), { issues });
		}

		it('returns 400 with field-scoped outcomes', async () => {
			const err = makeZodError([
				{ path: ['color'], message: 'Color must be a valid 6-digit hex color code' },
				{ path: ['slug'], message: 'Slug is required' },
			]);
			const res = apiFailure(err, 'fallback', false);
			expect(res.status).toBe(400);
			const body = (await res.json()) as { outcomes: Array<{ field: string; message: string }> };
			expect(body.outcomes).toEqual(
				expect.arrayContaining([
					expect.objectContaining({ field: 'color', message: 'Color must be a valid 6-digit hex color code' }),
					expect.objectContaining({ field: 'slug', message: 'Slug is required' }),
				]),
			);
		});

		it('produces an outcome with no field for root-level issues', async () => {
			const err = makeZodError([{ path: [], message: 'At least one field is required' }]);
			const res = apiFailure(err, 'fallback', false);
			expect(res.status).toBe(400);
			const body = (await res.json()) as { outcomes: Array<{ field?: string; message: string }> };
			const outcome = body.outcomes[0];
			expect(outcome.message).toBe('At least one field is required');
			expect(outcome.field).toBeUndefined();
		});

		it('joins nested path segments with dots', async () => {
			const err = makeZodError([{ path: ['address', 'street'], message: 'Street is required' }]);
			const res = apiFailure(err, 'fallback', false);
			const body = (await res.json()) as { outcomes: Array<{ field: string }> };
			expect(body.outcomes[0].field).toBe('address.street');
		});
	});

	describe('typed errors', () => {
		it('uses AccessError code and message', async () => {
			const err = new AccessError(403, 'Forbidden');
			const res = apiFailure(err, 'fallback', false);
			expect(res.status).toBe(403);
			const body = (await res.json()) as { outcomes: Array<{ message: string }> };
			expect(body.outcomes[0].message).toBe('Forbidden');
		});

		it('uses RepositoryError code and message when code < 500', async () => {
			const err = new NoRecordFoundError('User');
			const res = apiFailure(err, 'fallback', false);
			expect(res.status).toBe(404);
			const body = (await res.json()) as { outcomes: Array<{ message: string }> };
			expect(body.outcomes[0].message).toBe('User not found');
		});

		it('uses RepositoryError code for 400-range errors', async () => {
			const err = new InvalidUUIDError('abc', 'Post');
			const res = apiFailure(err, 'fallback', false);
			expect(res.status).toBe(400);
		});

		it('falls through to 500 for RepositoryError with code >= 500', async () => {
			const err = new TooManyRecordsFoundError('User', 2, 1);
			const res = apiFailure(err, 'fallback message', false);
			expect(res.status).toBe(500);
			const body = (await res.json()) as { outcomes: Array<{ message: string }> };
			expect(body.outcomes[0].message).toBe('fallback message');
		});
	});

	describe('verboseErrors: false', () => {
		it('returns 500 with fallback message, no diagnostics', async () => {
			const res = apiFailure(new Error('internal detail'), 'Something went wrong', false);
			expect(res.status).toBe(500);
			const body = (await res.json()) as { outcomes: Array<{ message: string; diagnostics?: unknown }> };
			expect(body.outcomes[0].message).toBe('Something went wrong');
			expect(body.outcomes[0].diagnostics).toBeUndefined();
		});
	});

	describe('verboseErrors: true', () => {
		it('includes diagnostics with error chain', async () => {
			const cause = new Error('root cause');
			const err = new Error('outer error', { cause });
			const res = apiFailure(err, 'fallback', true);
			const body = (await res.json()) as { outcomes: Array<{ diagnostics: { chain: string[] } }> };
			expect(body.outcomes[0].diagnostics.chain).toEqual(['outer error', 'root cause']);
		});

		it('handles non-Error values in diagnostics', async () => {
			const res = apiFailure('string error', 'fallback', true);
			const body = (await res.json()) as { outcomes: Array<{ diagnostics: { raw: string } }> };
			expect(body.outcomes[0].diagnostics.raw).toBe('string error');
		});
	});
});

// ─── actionSuccess ───────────────────────────────────────────────────────────

describe('actionSuccess', () => {
	it('returns data shape', () => {
		expect(actionSuccess({ id: 1 })).toEqual({ data: { id: 1 } });
	});

	it('has no outcomes field by default', () => {
		expect(actionSuccess({})).not.toHaveProperty('outcomes');
	});
});

// ─── actionPartial ───────────────────────────────────────────────────────────

describe('actionPartial', () => {
	it('returns data with outcomes', () => {
		const outcomes = [{ severity: 'warn' as const, message: 'ATP sync failed' }];
		expect(actionPartial({ id: 1 }, outcomes)).toEqual({ data: { id: 1 }, outcomes });
	});
});

// ─── actionFailure ───────────────────────────────────────────────────────────

describe('actionFailure', () => {
	describe('with pre-built outcomes array', () => {
		it('returns the outcomes directly', () => {
			const outcomes = [{ severity: 'error' as const, message: 'Something broke' }];
			expect(actionFailure(outcomes)).toEqual({ outcomes });
		});

		it('has no data field', () => {
			expect(actionFailure([{ severity: 'error' as const, message: 'err' }])).not.toHaveProperty('data');
		});
	});

	describe('with caught error — typed errors', () => {
		it('surfaces AccessError message directly', () => {
			const err = new AccessError(403, 'Forbidden');
			const result = actionFailure(err, 'fallback', false);
			expect(result).toEqual({ outcomes: [{ severity: 'error', message: 'Forbidden', code: 'ACCESS_DENIED' }] });
		});

		it('surfaces RepositoryError message when code < 500', () => {
			const err = new NoRecordFoundError('Topic');
			const result = actionFailure(err, 'fallback', false);
			expect(result).toMatchObject({ outcomes: [{ severity: 'error', message: 'Topic not found' }] });
		});

		it('uses fallback for RepositoryError with code >= 500', () => {
			const err = new TooManyRecordsFoundError('Topic', 2, 1);
			const result = actionFailure(err, 'Something went wrong', false);
			expect(result).toMatchObject({ outcomes: [{ severity: 'error', message: 'Something went wrong' }] });
		});
	});

	describe('with caught error — Zod-like', () => {
		function makeZodError(issues: Array<{ path: Array<string | number>; message: string }>): Error {
			return Object.assign(new Error('Validation error'), { issues });
		}

		it('produces field-scoped outcomes for field-level issues', () => {
			const err = makeZodError([{ path: ['email'], message: 'Email is required' }]);
			const result = actionFailure(err, 'fallback', false);
			expect(result).toMatchObject({
				outcomes: [{ severity: 'error', field: 'email', message: 'Email is required', code: 'VALIDATION' }],
			});
		});

		it('produces an outcome with no field for root-level issues', () => {
			const err = makeZodError([{ path: [], message: 'At least one is required' }]);
			const result = actionFailure(err, 'fallback', false) as { outcomes: Array<{ field?: string }> };
			expect(result.outcomes[0].field).toBeUndefined();
		});
	});

	describe('verboseErrors: false', () => {
		it('uses fallback message, no diagnostics', () => {
			const result = actionFailure(new Error('db exploded'), 'Something went wrong', false) as {
				outcomes: Array<{ message: string; diagnostics?: unknown }>;
			};
			expect(result.outcomes[0].message).toBe('Something went wrong');
			expect(result.outcomes[0].diagnostics).toBeUndefined();
		});
	});

	describe('verboseErrors: true', () => {
		it('includes diagnostics with error chain', () => {
			const cause = new Error('root cause');
			const err = new Error('outer error', { cause });
			const result = actionFailure(err, 'fallback', true) as unknown as {
				outcomes: Array<{ diagnostics: { chain: string[] } }>;
			};
			expect(result.outcomes[0].diagnostics.chain).toEqual(['outer error', 'root cause']);
		});

		it('walks nested causes recursively', () => {
			const root = new Error('root');
			const mid = new Error('middle', { cause: root });
			const err = new Error('outer', { cause: mid });
			const result = actionFailure(err, 'fallback', true) as unknown as {
				outcomes: Array<{ diagnostics: { chain: string[] } }>;
			};
			expect(result.outcomes[0].diagnostics.chain).toEqual(['outer', 'middle', 'root']);
		});

		it('handles non-Error top-level values', () => {
			const result = actionFailure('string error', 'fallback', true) as unknown as {
				outcomes: Array<{ diagnostics: { raw: string } }>;
			};
			expect(result.outcomes[0].diagnostics.raw).toBe('string error');
		});
	});
});

// ─── toFormErrors ────────────────────────────────────────────────────────────

describe('toFormErrors', () => {
	it('returns undefined for a success state', () => {
		expect(toFormErrors(actionSuccess({ id: 1 }))).toBeUndefined();
	});

	it('returns undefined for a partial state (no error-severity outcomes)', () => {
		expect(toFormErrors(actionPartial({ id: 1 }, [{ severity: 'warn', message: 'ATP sync failed' }]))).toBeUndefined();
	});

	it('maps form-level errors (no field) to the form key', () => {
		const state = actionFailure([
			{ severity: 'error', message: 'Something went wrong' },
			{ severity: 'error', message: 'Try again' },
		]);
		expect(toFormErrors(state)).toMatchObject({ form: 'Something went wrong, Try again' });
	});

	it('omits the form key when there are no form-level errors', () => {
		const state = actionFailure([{ severity: 'error', message: 'Email is required', field: 'email' }]);
		expect(toFormErrors(state)).not.toHaveProperty('form');
	});

	it('maps field errors to single strings', () => {
		const state = actionFailure([
			{ severity: 'error', message: 'Email is required', field: 'email' },
			{ severity: 'error', message: 'Name is too short', field: 'name' },
		]);
		expect(toFormErrors(state)).toEqual({
			fields: { email: 'Email is required', name: 'Name is too short' },
		});
	});

	it('returns empty fields when only form-level errors exist', () => {
		const state = actionFailure([{ severity: 'error', message: 'Oops' }]);
		expect(toFormErrors(state)).toEqual({ form: 'Oops', fields: {} });
	});

	it('handles both form-level and field errors together', () => {
		const state = actionFailure([
			{ severity: 'error', message: 'Server error' },
			{ severity: 'error', message: 'Email is taken', field: 'email' },
		]);
		expect(toFormErrors(state)).toEqual({
			form: 'Server error',
			fields: { email: 'Email is taken' },
		});
	});
});
