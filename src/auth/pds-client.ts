import { Client } from '@atproto/lex';
import { AtpOperationError } from '../errors/repository-error';

function wrapXrpcError(error: unknown): never {
	if (error instanceof Error && typeof (error as { shouldRetry?: unknown }).shouldRetry === 'function') {
		throw new AtpOperationError('xrpc call', error);
	}
	throw error;
}

/**
 * A drop-in replacement for `@atproto/lex`'s `Client` that wraps XRPC errors
 * (XrpcError/XrpcResponseError) as {@link AtpOperationError} before they reach
 * application code. This ensures callers get a consistent error type with a
 * reliable {@link AtpOperationError.retryable} flag.
 */
export class PdsClient extends Client {
	override createRecord(...args: Parameters<Client['createRecord']>): ReturnType<Client['createRecord']> {
		return super.createRecord(...args).catch(wrapXrpcError);
	}

	override putRecord(...args: Parameters<Client['putRecord']>): ReturnType<Client['putRecord']> {
		return super.putRecord(...args).catch(wrapXrpcError);
	}
}
