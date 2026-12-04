import type { EnvironmentOptions, Plugin } from 'vite';

export function rwsdkAtp(): Plugin[] {
	return [
		{
			name: 'rwsdk-atp-patch-redirect',
			// Exclude this package from esbuild pre-bundling in worker environments so
			// that the transform hook below can patch redirect:'error' in atproto deps.
			// Pre-bundling bypasses transform hooks, so without this exclude the patch
			// never applies when the package is installed (vs. locally linked).
			configEnvironment(name: string): EnvironmentOptions | null | undefined {
				if (name !== 'client') {
					return {
						optimizeDeps: {
							exclude: ['@arsdehnel/rwsdk-atp'],
						},
					};
				}
			},
			transform(code: string, id: string): string | null {
				if (id.includes('@atproto') || id.includes('atproto-labs')) {
					const patched = code.replace(/redirect:\s*['"]error['"]/g, "redirect: 'manual'");
					return patched !== code ? patched : null;
				}
				return null;
			},
		},
	];
}
