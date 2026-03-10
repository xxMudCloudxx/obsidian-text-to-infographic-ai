import { Editor, MarkdownView } from "obsidian";

export interface ContentStructure {
	hasHeadings: boolean;
	headingDepth: number;
	hasList: boolean;
	hasOrderedList: boolean;
	hasTable: boolean;
	estimatedItems: number;
	contentType:
		| "steps"
		| "comparison"
		| "hierarchy"
		| "data"
		| "list"
		| "timeline"
		| "mixed";
}

export interface ExtractionResult {
	content: string;
	mode: "full" | "section" | "selection";
	title: string;
	structure: ContentStructure;
}

export class ContentExtractor {
	/**
	 * 提取整篇文档
	 */
	extractFullDocument(editor: Editor, view: MarkdownView): ExtractionResult {
		const content = editor.getValue();
		const title = view.file?.basename ?? "Untitled";
		return {
			content,
			mode: "full",
			title,
			structure: this.analyzeStructure(content),
		};
	}

	/**
	 * 提取光标所在章节（从当前标题到下一个同级或更高级标题）
	 */
	extractCurrentSection(
		editor: Editor,
		view: MarkdownView,
	): ExtractionResult {
		const content = editor.getValue();
		const cursorLine = editor.getCursor().line;
		const lines = content.split("\n");

		// 向上找最近的标题
		let sectionStart = 0;
		let sectionLevel = 0;
		let sectionTitle = view.file?.basename ?? "Untitled";

		for (let i = cursorLine; i >= 0; i--) {
			const match = lines[i]?.match(/^(#{1,6})\s+(.+)/);
			if (match) {
				sectionStart = i;
				sectionLevel = match[1]!.length;
				sectionTitle = match[2]!.trim();
				break;
			}
		}

		// 向下找同级或更高级标题
		let sectionEnd = lines.length;
		for (let i = sectionStart + 1; i < lines.length; i++) {
			const match = lines[i]?.match(/^(#{1,6})\s+/);
			if (match && match[1]!.length <= sectionLevel) {
				sectionEnd = i;
				break;
			}
		}

		const sectionContent = lines.slice(sectionStart, sectionEnd).join("\n");
		return {
			content: sectionContent,
			mode: "section",
			title: sectionTitle,
			structure: this.analyzeStructure(sectionContent),
		};
	}

	/**
	 * 提取选中文本
	 */
	extractSelection(editor: Editor, view: MarkdownView): ExtractionResult {
		const content = editor.getSelection();
		const title = view.file?.basename ?? "Untitled";
		return {
			content,
			mode: "selection",
			title,
			structure: this.analyzeStructure(content),
		};
	}

	/**
	 * 自动判断提取模式
	 */
	extract(editor: Editor, view: MarkdownView): ExtractionResult {
		const selection = editor.getSelection();
		if (selection && selection.trim().length > 0) {
			return this.extractSelection(editor, view);
		}
		return this.extractFullDocument(editor, view);
	}

	/**
	 * 分析内容结构
	 */
	private analyzeStructure(content: string): ContentStructure {
		const lines = content.split("\n");

		const headings = lines.filter((l) => /^#{1,6}\s+/.test(l));
		const hasHeadings = headings.length > 0;
		const headingDepth = headings.reduce((max, h) => {
			const level = (h.match(/^(#+)/) || [""])[0].length;
			return Math.max(max, level);
		}, 0);

		const hasList = lines.some((l) => /^\s*[-*+]\s+/.test(l));
		const hasOrderedList = lines.some((l) => /^\s*\d+\.\s+/.test(l));
		const hasTable = lines.some((l) => /^\|.*\|/.test(l));

		// 估算数据项数量
		const listItems = lines.filter(
			(l) => /^\s*[-*+]\s+/.test(l) || /^\s*\d+\.\s+/.test(l),
		).length;
		const estimatedItems = Math.max(headings.length, listItems, 1);

		// 推断内容类型
		const contentLower = content.toLowerCase();
		let contentType: ContentStructure["contentType"] = "mixed";

		const comparisonKeywords = [
			"vs",
			"对比",
			"比较",
			"优点",
			"缺点",
			"优势",
			"劣势",
			"pros",
			"cons",
			"利",
			"弊",
		];
		const stepKeywords = [
			"步骤",
			"第一步",
			"第二步",
			"step",
			"流程",
			"阶段",
			"phase",
			"首先",
			"然后",
			"最后",
		];
		const timelineKeywords = [
			"年",
			"月",
			"日",
			"时间",
			"timeline",
			"历史",
			"里程碑",
			"演进",
			"发展",
		];

		if (comparisonKeywords.some((k) => contentLower.includes(k))) {
			contentType = "comparison";
		} else if (
			hasOrderedList ||
			stepKeywords.some((k) => contentLower.includes(k))
		) {
			contentType = "steps";
		} else if (timelineKeywords.some((k) => contentLower.includes(k))) {
			contentType = "timeline";
		} else if (hasTable) {
			contentType = "data";
		} else if (headingDepth >= 3) {
			contentType = "hierarchy";
		} else if (hasList) {
			contentType = "list";
		}

		return {
			hasHeadings,
			headingDepth,
			hasList,
			hasOrderedList,
			hasTable,
			estimatedItems,
			contentType,
		};
	}
}
