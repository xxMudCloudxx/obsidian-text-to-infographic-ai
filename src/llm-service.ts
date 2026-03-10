import { InfographicGeneratorSettings } from "./settings";
import {
	INFOGRAPHIC_SYSTEM_PROMPT,
	USER_PROMPT_TEMPLATE,
} from "./prompts/infographic-skill";

export interface GenerateOptions {
	content: string;
	template: string;
	theme: string;
	maxItems: number;
	customPrompt?: string;
	onChunk?: (chunk: string, fullText: string) => void;
}

export class LLMService {
	constructor(private settings: InfographicGeneratorSettings) {}

	async generate(options: GenerateOptions): Promise<string> {
		const { content, template, theme, maxItems, customPrompt, onChunk } =
			options;

		if (!this.settings.apiKey) {
			throw new Error("请先在设置中配置 API Key");
		}

		let themeInstruction = "";
		if (theme === "dark") {
			themeInstruction = "请使用暗色主题 (theme dark)";
		} else if (theme === "rough") {
			themeInstruction =
				"请使用手绘风格 (theme 中添加 stylize rough 和 font-family 851tegakizatsu)";
		}

		let userPrompt = USER_PROMPT_TEMPLATE.replace("{template}", template)
			.replace("{themeInstruction}", themeInstruction)
			.replace("{content}", this.truncateContent(content));

		if (customPrompt?.trim()) {
			userPrompt += `\n\n用户额外要求：${customPrompt.trim()}`;
		}

		const request = this.buildRequest(userPrompt);

		try {
			const response = await fetch(request.url, {
				method: "POST",
				headers: request.headers,
				body: JSON.stringify(request.body),
			});

			if (!response.ok) {
				const errorText = await response.text();
				throw new Error(
					`API 请求失败 (${response.status}): ${errorText}`,
				);
			}

			if (!response.body) {
				return this.cleanSyntax(
					await this.readNonStreamResponse(response),
				);
			}

			const contentType = response.headers.get("content-type") || "";
			if (/text\/event-stream/i.test(contentType)) {
				return await this.readStream(response.body, onChunk);
			}

			// Some providers return regular JSON/text even when stream=true.
			return this.cleanSyntax(await this.readNonStreamResponse(response));
		} catch (error) {
			if (error instanceof Error) {
				throw error;
			}
			throw new Error(`LLM 调用失败: ${String(error)}`);
		}
	}

	private buildRequest(userPrompt: string): {
		url: string;
		headers: Record<string, string>;
		body: Record<string, any>;
	} {
		switch (this.settings.protocol) {
			case "anthropic":
				return this.buildAnthropicRequest(userPrompt);
			case "gemini":
				return this.buildGeminiRequest(userPrompt);
			case "openai-compatible":
			default:
				return this.buildOpenAICompatibleRequest(userPrompt);
		}
	}

	private buildOpenAICompatibleRequest(userPrompt: string) {
		const url = `${this.settings.baseUrl.replace(/\/+$/, "")}/chat/completions`;
		return {
			url,
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${this.settings.apiKey}`,
			},
			body: {
				model: this.settings.model,
				messages: [
					{ role: "system", content: INFOGRAPHIC_SYSTEM_PROMPT },
					{ role: "user", content: userPrompt },
				],
				max_tokens: this.settings.maxTokens,
				temperature: 0.3,
				stream: true,
			},
		};
	}

	private buildAnthropicRequest(userPrompt: string) {
		const url = `${this.settings.baseUrl.replace(/\/+$/, "")}/messages`;
		return {
			url,
			headers: {
				"Content-Type": "application/json",
				"x-api-key": this.settings.apiKey,
				"anthropic-version": "2023-06-01",
			},
			body: {
				model: this.settings.model,
				max_tokens: this.settings.maxTokens,
				temperature: 0.3,
				system: INFOGRAPHIC_SYSTEM_PROMPT,
				messages: [{ role: "user", content: userPrompt }],
				stream: false,
			},
		};
	}

	private buildGeminiRequest(userPrompt: string) {
		const trimmedBase = this.settings.baseUrl.replace(/\/+$/, "");
		const modelPath = `/models/${encodeURIComponent(this.settings.model)}:generateContent`;
		const url = `${trimmedBase}${modelPath}`;

		return {
			url,
			headers: {
				"Content-Type": "application/json",
				"x-goog-api-key": this.settings.apiKey,
			},
			body: {
				systemInstruction: {
					parts: [{ text: INFOGRAPHIC_SYSTEM_PROMPT }],
				},
				contents: [
					{
						role: "user",
						parts: [{ text: userPrompt }],
					},
				],
				generationConfig: {
					temperature: 0.3,
					maxOutputTokens: this.settings.maxTokens,
				},
			},
		};
	}

	private async readNonStreamResponse(response: Response): Promise<string> {
		const contentType = response.headers.get("content-type") || "";
		if (/application\/json/i.test(contentType)) {
			const json = await response.json();
			const text = this.extractTextFromPayload(json);
			if (text) return text;
			throw new Error("API 返回 JSON，但未找到可解析的文本内容");
		}

		const raw = await response.text();
		// Try parse plain text as JSON first (some providers omit JSON content-type)
		try {
			const parsed = JSON.parse(raw);
			const text = this.extractTextFromPayload(parsed);
			if (text) return text;
		} catch {
			// ignore parse error, fallback to raw text
		}

		return raw;
	}

	private async readStream(
		body: ReadableStream<Uint8Array>,
		onChunk?: (chunk: string, fullText: string) => void,
	): Promise<string> {
		const reader = body.getReader();
		const decoder = new TextDecoder();
		let fullText = "";
		let buffer = "";

		try {
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;

				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split("\n");
				buffer = lines.pop() || "";

				for (const line of lines) {
					const trimmed = line.trim();
					if (!trimmed || !trimmed.startsWith("data: ")) continue;

					const data = trimmed.slice(6);
					if (data === "[DONE]") continue;

					try {
						const parsed = JSON.parse(data);
						const delta = this.extractTextFromSseChunk(parsed);
						if (delta) {
							fullText += delta;
							onChunk?.(delta, fullText);
						}
					} catch {
						// 解析失败的行安全忽略
					}
				}
			}
		} finally {
			reader.releaseLock();
		}

		return this.cleanSyntax(fullText);
	}

	private extractTextFromSseChunk(payload: any): string {
		// OpenAI-compatible delta streaming
		const delta = payload?.choices?.[0]?.delta;
		if (typeof delta?.content === "string") return delta.content;

		// Some providers stream full message chunks
		const messageContent = payload?.choices?.[0]?.message?.content;
		const messageText = this.normalizeMessageContent(messageContent);
		if (messageText) return messageText;

		// Anthropic-like / custom outputs
		if (typeof payload?.output_text === "string")
			return payload.output_text;
		if (typeof payload?.response === "string") return payload.response;

		const contentText = this.normalizeMessageContent(payload?.content);
		if (contentText) return contentText;

		return "";
	}

	private extractTextFromPayload(payload: any): string {
		const openAiMessage = this.normalizeMessageContent(
			payload?.choices?.[0]?.message?.content,
		);
		if (openAiMessage) return openAiMessage;

		const openAiText = this.normalizeMessageContent(
			payload?.choices?.[0]?.text,
		);
		if (openAiText) return openAiText;

		if (typeof payload?.output_text === "string")
			return payload.output_text;
		if (typeof payload?.response === "string") return payload.response;

		const anthropicContent = this.normalizeMessageContent(payload?.content);
		if (anthropicContent) return anthropicContent;

		const geminiParts = this.normalizeMessageContent(
			payload?.candidates?.[0]?.content?.parts,
		);
		if (geminiParts) return geminiParts;

		const contentText = this.normalizeMessageContent(payload?.content);
		if (contentText) return contentText;

		return "";
	}

	private normalizeMessageContent(content: any): string {
		if (typeof content === "string") return content;
		if (!Array.isArray(content)) return "";

		return content
			.map((item) => {
				if (typeof item === "string") return item;
				if (typeof item?.text === "string") return item.text;
				if (typeof item?.content === "string") return item.content;
				return "";
			})
			.filter(Boolean)
			.join("\n");
	}

	private cleanSyntax(text: string): string {
		let cleaned = text.trim();

		// Remove wrapping code fences (```infographic ... ``` or ``` ... ```)
		cleaned = cleaned.replace(/^```(?:infographic)?\s*\n?/i, "");
		cleaned = cleaned.replace(/\n?```\s*$/i, "");
		cleaned = cleaned.trim();

		// Find the first line starting with "infographic " and discard any preamble
		const lines = cleaned.split("\n");
		const firstContentLine = lines.findIndex((l) =>
			l.trim().startsWith("infographic "),
		);
		if (firstContentLine > 0) {
			cleaned = lines.slice(firstContentLine).join("\n");
		}

		// Remove trailing explanation text after the DSL block ends
		// DSL blocks end when indentation returns to 0 after data/theme sections
		const cleanedLines = cleaned.split("\n");
		let lastDslLine = cleanedLines.length - 1;
		for (let i = cleanedLines.length - 1; i > 0; i--) {
			const line = cleanedLines[i]!;
			// Skip empty lines at end
			if (line.trim() === "") continue;
			// If line starts with text that doesn't look like DSL (no indent, not a keyword)
			if (
				!/^\s/.test(line) &&
				!/^(infographic|data|theme|root|order)\b/.test(line) &&
				!/^-\s/.test(line)
			) {
				lastDslLine = i - 1;
				continue;
			}
			break;
		}
		if (lastDslLine < cleanedLines.length - 1) {
			cleaned = cleanedLines.slice(0, lastDslLine + 1).join("\n");
		}

		return cleaned.trim();
	}

	private truncateContent(content: string): string {
		const maxChars = 8000;
		if (content.length <= maxChars) return content;

		const lines = content.split("\n");
		const headings = lines
			.map((line, index) => ({ line, index }))
			.filter(({ line }) => /^#{1,6}\s+/.test(line));

		if (headings.length > 0) {
			const result: string[] = [];
			let currentLength = 0;

			for (let i = 0; i < lines.length && currentLength < maxChars; i++) {
				const line = lines[i];
				if (line !== undefined) {
					result.push(line);
					currentLength += line.length + 1;
				}
			}

			return result.join("\n") + "\n\n[... 内容已截断 ...]";
		}

		return content.slice(0, maxChars) + "\n\n[... 内容已截断 ...]";
	}
}
