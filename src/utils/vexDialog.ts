export type DialogRequest = { question: string; context?: string };
export type DialogReply = { answer: string; provider: string };

// Providers run on the server. The configured adapter owns the credentials.
export interface VexProvider {
	readonly name: string;
	answer(question: string, signal: AbortSignal, context?: string): Promise<string>;
}

export async function askProvider(
	provider: VexProvider | undefined,
	request: DialogRequest,
	signal: AbortSignal
): Promise<DialogReply | null> {
	if (!provider) return null;
	const question = request.question.trim();
	if (!question || question.length > 600) throw Error('Invalid question');
	signal.throwIfAborted();
	if (request.context !== undefined && (typeof request.context !== 'string' || request.context.length > 2400))
		throw Error('Invalid context');
	const answer = await provider.answer(question, signal, request.context);
	signal.throwIfAborted();
	return validateReply({ provider: provider.name, answer });
}

// Never forward navigation, commands or arbitrary URLs from an AI response.
export function validateReply(raw: unknown): DialogReply {
	const data = raw as DialogReply;
	if (
		typeof data?.answer !== 'string' ||
		!data.answer.trim() ||
		data.answer.length > 4000 ||
		typeof data.provider !== 'string' ||
		!data.provider.trim() ||
		data.provider.length > 64
	)
		throw Error('Invalid reply');
	return { answer: data.answer.trim(), provider: data.provider.trim() };
}
