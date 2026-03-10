import { Editor, MarkdownView, Notice, MarkdownFileInfo } from "obsidian";
import type InfographicGeneratorPlugin from "./main";
import { ContentExtractor } from "./content-extractor";
import { TemplateRecommender } from "./template-recommender";
import { TemplatePickerModal } from "./template-picker-modal";
import { LLMService } from "./llm-service";
import { DocumentWriter } from "./document-writer";

export class CommandManager {
	private extractor = new ContentExtractor();
	private recommender = new TemplateRecommender();
	private writer = new DocumentWriter();

	constructor(private plugin: InfographicGeneratorPlugin) {}

	registerCommands() {
		this.plugin.addCommand({
			id: "generate-infographic",
			name: "生成信息图（智能判断）",
			editorCallback: (editor, view) =>
				this.handleGenerate(editor, view, "auto"),
		});

		this.plugin.addCommand({
			id: "generate-from-doc",
			name: "从整篇文档生成信息图",
			editorCallback: (editor, view) =>
				this.handleGenerate(editor, view, "full"),
		});

		this.plugin.addCommand({
			id: "generate-from-section",
			name: "从当前章节生成信息图",
			editorCallback: (editor, view) =>
				this.handleGenerate(editor, view, "section"),
		});

		this.plugin.addCommand({
			id: "generate-from-selection",
			name: "从选中内容生成信息图",
			editorCheckCallback: (checking, editor, view) => {
				const hasSelection = editor.getSelection()?.trim().length > 0;
				if (checking) return hasSelection;
				if (hasSelection) {
					this.handleGenerate(editor, view, "selection");
				}
				return true;
			},
		});
	}

	private async handleGenerate(
		editor: Editor,
		view: MarkdownView | MarkdownFileInfo,
		requestedMode: "auto" | "full" | "section" | "selection",
	) {
		// 确保这是一个完整视图以获取 title/basemane 属性
		const fullView = view as unknown as { file?: { basename: string } };
		const extractionView = { file: fullView?.file } as MarkdownView;
		if (!this.plugin.settings.apiKey) {
			new Notice("❌ 请先在设置中配置 API Key");
			return;
		}

		let extraction;
		try {
			switch (requestedMode) {
				case "full":
					extraction = this.extractor.extractFullDocument(
						editor,
						extractionView,
					);
					break;
				case "section":
					extraction = this.extractor.extractCurrentSection(
						editor,
						extractionView,
					);
					break;
				case "selection":
					extraction = this.extractor.extractSelection(
						editor,
						extractionView,
					);
					break;
				default:
					extraction = this.extractor.extract(editor, extractionView);
			}
		} catch (e) {
			new Notice(`❌ 内容提取失败: ${e}`);
			return;
		}

		if (!extraction.content.trim()) {
			new Notice("⚠️ 当前没有可转换的内容");
			return;
		}

		const recommendation = this.recommender.recommend(extraction.structure);

		new TemplatePickerModal(
			this.plugin.app,
			recommendation,
			this.plugin.settings.defaultTheme,
			async (pickerResult) => {
				if (!pickerResult.confirmed) return;

				const llm = new LLMService(this.plugin.settings);
				const notice = new Notice("🔄 正在生成信息图...", 0);

				try {
					// Pre-insert placeholder to lock position
					const placeholder = this.writer.createPlaceholder(
						editor,
						extraction.mode,
						this.plugin.settings.insertPosition,
					);

					const result = await llm.generate({
						content: extraction.content,
						template: pickerResult.template,
						theme: pickerResult.theme,
						maxItems: this.plugin.settings.maxItems,
						customPrompt: pickerResult.customPrompt,
					});

					notice.hide();

					// Replace placeholder with final result
					placeholder.finalize(result);

					new Notice("✅ 信息图已生成！", 3000);
				} catch (error) {
					notice.hide();
					const msg =
						error instanceof Error ? error.message : String(error);
					new Notice(`❌ 生成失败: ${msg}`, 5000);
					console.error("Infographic generation error:", error);
				}
			},
		).open();
	}
}
