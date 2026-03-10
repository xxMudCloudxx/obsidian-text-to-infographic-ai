import { App, Editor, MarkdownView } from "obsidian";
import { ConfirmOverwriteModal, ConfirmAction } from "./confirm-modal";

export interface WriteOptions {
	editor: Editor;
	view: MarkdownView;
	syntax: string;
	mode: "full" | "section" | "selection";
	insertPosition: "cursor" | "end";
	confirmOverwrite: boolean;
	app: App;
}

export interface PlaceholderHandle {
	finalize(syntax: string): void;
}

const PLACEHOLDER_MARKER = "infographic loading";
const PLACEHOLDER_DSL = `${PLACEHOLDER_MARKER}\n  Generating...`;

export class DocumentWriter {
	/**
	 * Insert a placeholder code block at the correct position and return
	 * a handle to replace it with the final content after generation.
	 */
	createPlaceholder(
		editor: Editor,
		mode: "full" | "section" | "selection",
		insertPosition: "cursor" | "end",
	): PlaceholderHandle {
		const insertLine = this.calculateInsertLine(
			editor,
			mode,
			insertPosition,
		);
		const targetLine = Math.min(insertLine, editor.lastLine() + 1);
		const needsLeadingNewline =
			targetLine > 0 &&
			(editor.getLine(targetLine - 1)?.trim() ?? "") !== "";
		const prefix = needsLeadingNewline ? "\n" : "";
		const placeholder = `${prefix}\`\`\`infographic\n${PLACEHOLDER_DSL}\n\`\`\`\n`;

		editor.replaceRange(placeholder, { line: targetLine, ch: 0 });

		return {
			finalize: (syntax: string) => {
				// Scan document for the placeholder block by content pattern
				// instead of relying on captured line numbers (which drift if
				// the user edits the document during generation).
				const block = this.findPlaceholderBlock(editor);
				if (!block) return;

				// Replace entire block (opening fence through closing fence)
				const replacement = `\`\`\`infographic\n${syntax}\n\`\`\`\n`;
				editor.replaceRange(
					replacement,
					{ line: block.start, ch: 0 },
					{ line: block.end + 1, ch: 0 },
				);
			},
		};
	}

	/**
	 * Find a placeholder code block by scanning for the marker content.
	 * Returns the opening fence line and closing fence line, or null.
	 */
	private findPlaceholderBlock(
		editor: Editor,
	): { start: number; end: number } | null {
		for (let i = 0; i <= editor.lastLine(); i++) {
			if (editor.getLine(i)?.trim() !== "```infographic") continue;

			// Check if next line is the placeholder marker
			if (
				i + 1 <= editor.lastLine() &&
				editor.getLine(i + 1)?.trim() === PLACEHOLDER_MARKER
			) {
				// Find closing fence
				for (let j = i + 2; j <= editor.lastLine(); j++) {
					if (editor.getLine(j)?.trim() === "```") {
						return { start: i, end: j };
					}
				}
			}
		}
		return null;
	}

	private calculateInsertLine(
		editor: Editor,
		mode: "full" | "section" | "selection",
		insertPosition: "cursor" | "end",
	): number {
		if (mode === "selection") {
			const cursor = editor.getCursor("to");
			return cursor.line + 1;
		}
		if (mode === "section") {
			return this.findSectionEnd(editor);
		}
		// full mode
		if (insertPosition === "end") {
			return editor.lastLine() + 1;
		}
		return editor.getCursor().line;
	}

	private findClosingFence(editor: Editor, startLine: number): number {
		for (let i = startLine + 1; i <= editor.lastLine(); i++) {
			if (editor.getLine(i)?.trim() === "```") {
				return i;
			}
		}
		return -1;
	}

	async write(options: WriteOptions): Promise<void> {
		const { editor, syntax, mode, insertPosition, confirmOverwrite, app } =
			options;

		if (mode === "selection") {
			const cursor = editor.getCursor("to");
			const insertLine = cursor.line + 1;
			this.insertCodeBlock(editor, insertLine, syntax);
			return;
		}

		if (mode === "section") {
			const sectionEnd = this.findSectionEnd(editor);
			if (
				confirmOverwrite &&
				this.hasInfographicBlock(
					editor,
					editor.getCursor().line,
					sectionEnd,
				)
			) {
				const action = await this.askOverwrite(app);
				if (action === "cancel") return;
				if (action === "overwrite") {
					this.replaceExistingBlock(
						editor,
						editor.getCursor().line,
						sectionEnd,
						syntax,
					);
					return;
				}
			}
			this.insertCodeBlock(editor, sectionEnd, syntax);
			return;
		}

		// full 模式
		if (insertPosition === "end") {
			const lastLine = editor.lastLine();
			if (confirmOverwrite && this.hasInfographicBlockAtEnd(editor)) {
				const action = await this.askOverwrite(app);
				if (action === "cancel") return;
				if (action === "overwrite") {
					this.replaceLastInfographicBlock(editor, syntax);
					return;
				}
			}
			this.insertCodeBlock(editor, lastLine + 1, syntax);
		} else {
			const cursor = editor.getCursor();
			this.insertCodeBlock(editor, cursor.line, syntax);
		}
	}

	private insertCodeBlock(editor: Editor, line: number, syntax: string) {
		const targetLine = Math.min(line, editor.lastLine() + 1);
		// Ensure blank line separation from preceding content
		const needsLeadingNewline =
			targetLine > 0 &&
			(editor.getLine(targetLine - 1)?.trim() ?? "") !== "";
		const prefix = needsLeadingNewline ? "\n" : "";
		const codeBlock = `${prefix}\`\`\`infographic\n${syntax}\n\`\`\`\n`;
		editor.replaceRange(codeBlock, { line: targetLine, ch: 0 });
	}

	private findSectionEnd(editor: Editor): number {
		const cursorLine = editor.getCursor().line;
		const currentLine = editor.getLine(cursorLine) || "";
		const match = currentLine.match(/^(#{1,6})\s+/);
		const level = match ? match[1]!.length : 1;

		for (let i = cursorLine + 1; i <= editor.lastLine(); i++) {
			const lineMatch = editor.getLine(i)?.match(/^(#{1,6})\s+/);
			if (lineMatch && lineMatch[1]!.length <= level) {
				return i;
			}
		}
		return editor.lastLine() + 1;
	}

	private hasInfographicBlock(
		editor: Editor,
		startLine: number,
		endLine: number,
	): boolean {
		for (let i = startLine; i < endLine; i++) {
			if (editor.getLine(i).trim().startsWith("```infographic")) {
				return true;
			}
		}
		return false;
	}

	private hasInfographicBlockAtEnd(editor: Editor): boolean {
		for (
			let i = editor.lastLine();
			i >= Math.max(0, editor.lastLine() - 30);
			i--
		) {
			if (editor.getLine(i).trim().startsWith("```infographic")) {
				return true;
			}
		}
		return false;
	}

	private replaceExistingBlock(
		editor: Editor,
		startLine: number,
		endLine: number,
		syntax: string,
	) {
		for (let i = startLine; i < endLine; i++) {
			if (editor.getLine(i).trim().startsWith("```infographic")) {
				for (let j = i + 1; j < endLine; j++) {
					if (editor.getLine(j).trim() === "```") {
						const replacement = `\`\`\`infographic\n${syntax}\n\`\`\`\n`;
						editor.replaceRange(
							replacement,
							{ line: i, ch: 0 },
							{ line: j + 1, ch: 0 },
						);
						return;
					}
				}
			}
		}
	}

	private replaceLastInfographicBlock(editor: Editor, syntax: string) {
		for (let i = editor.lastLine(); i >= 0; i--) {
			if (editor.getLine(i).trim().startsWith("```infographic")) {
				for (let j = i + 1; j <= editor.lastLine(); j++) {
					if (editor.getLine(j).trim() === "```") {
						const replacement = `\`\`\`infographic\n${syntax}\n\`\`\`\n`;
						editor.replaceRange(
							replacement,
							{ line: i, ch: 0 },
							{ line: j + 1, ch: 0 },
						);
						return;
					}
				}
			}
		}
	}

	private askOverwrite(app: App): Promise<ConfirmAction> {
		return new Promise((resolve) => {
			new ConfirmOverwriteModal(app, resolve).open();
		});
	}
}
