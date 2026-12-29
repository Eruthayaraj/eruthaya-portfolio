export function isForbiddenEntry(name: string): boolean;
export function secretValues(devVars: string): string[];
export function assertSafe(files: readonly { name: string; data: { includes(value: string): boolean } }[], secrets: readonly string[]): void;
