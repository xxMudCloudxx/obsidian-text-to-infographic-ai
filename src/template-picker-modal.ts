import { App, Modal, Setting } from "obsidian";
import {
	TemplateRecommendation,
	TemplateCategory,
	TEMPLATE_CATEGORIES,
} from "./template-recommender";

export interface TemplatePickerResult {
	template: string;
	theme: string;
	customPrompt: string;
	confirmed: boolean;
}

export class TemplatePickerModal extends Modal {
	private result: TemplatePickerResult;
	private onSubmit: (result: TemplatePickerResult) => void;
	private recommendation: TemplateRecommendation;
	private selectedCategory: TemplateCategory;
	private templateDropdownEl: HTMLSelectElement | null = null;

	constructor(
		app: App,
		recommendation: TemplateRecommendation,
		defaultTheme: string,
		onSubmit: (result: TemplatePickerResult) => void,
	) {
		super(app);
		this.recommendation = recommendation;
		this.onSubmit = onSubmit;
		this.selectedCategory = recommendation.category;
		this.result = {
			template: recommendation.primary,
			theme: defaultTheme,
			customPrompt: "",
			confirmed: false,
		};
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("infographic-generator-modal");

		contentEl.createEl("h2", { text: "生成信息图" });

		// 官网画廊链接
		const galleryHint = contentEl.createDiv({
			cls: "infographic-gallery-hint",
		});
		galleryHint.createSpan({ text: "💡 不知道选哪个？" });
		const link = galleryHint.createEl("a", {
			text: "查看官网示例 →",
			href: "https://infographic.antv.vision/gallery",
		});
		link.setAttr("target", "_blank");
		link.setAttr("rel", "noopener noreferrer");

		// 推荐信息
		const infoDiv = contentEl.createDiv({
			cls: "infographic-recommendation-info",
		});
		infoDiv.createEl("p", {
			text: `📊 推荐模板：${this.recommendation.primary}`,
		});
		infoDiv.createEl("p", {
			text: `💡 ${this.recommendation.reason}`,
			cls: "infographic-reason",
		});

		// 模板类别选择
		new Setting(contentEl).setName("模板类别").addDropdown((dropdown) => {
			for (const [key, value] of Object.entries(TEMPLATE_CATEGORIES)) {
				dropdown.addOption(key, value.label);
			}
			dropdown.setValue(this.selectedCategory);
			dropdown.onChange((value) => {
				this.selectedCategory = value as TemplateCategory;
				this.updateTemplateDropdown();
			});
		});

		// 具体模板选择
		const templateSetting = new Setting(contentEl).setName("具体模板");

		templateSetting.addDropdown((dropdown) => {
			this.templateDropdownEl = dropdown.selectEl;
			this.populateTemplates(dropdown.selectEl);
			dropdown.onChange((value) => {
				this.result.template = value;
			});
		});

		// 主题选择
		new Setting(contentEl).setName("主题风格").addDropdown((dropdown) => {
			dropdown.addOption("default", "默认（浅色）");
			dropdown.addOption("dark", "暗色");
			dropdown.addOption("rough", "手绘风格");
			dropdown.setValue(this.result.theme);
			dropdown.onChange((value) => {
				this.result.theme = value;
			});
		});

		// 自定义提示词
		new Setting(contentEl)
			.setName("自定义提示词")
			.setDesc("告诉 AI 你希望信息图重点突出什么内容")
			.addTextArea((textArea) => {
				textArea
					.setPlaceholder(
						"例如：重点突出时间线、使用简短关键词、关注对比关系...",
					)
					.setValue(this.result.customPrompt)
					.onChange((value) => {
						this.result.customPrompt = value;
					});
				textArea.inputEl.rows = 3;
				textArea.inputEl.addClass("infographic-custom-prompt");
			});

		// 按钮
		const buttonDiv = contentEl.createDiv({
			cls: "infographic-modal-buttons",
		});

		const cancelBtn = buttonDiv.createEl("button", { text: "取消" });
		cancelBtn.addEventListener("click", () => {
			this.result.confirmed = false;
			this.close();
		});

		const submitBtn = buttonDiv.createEl("button", {
			text: "🚀 生成信息图",
			cls: "mod-cta",
		});
		submitBtn.addEventListener("click", () => {
			this.result.confirmed = true;
			this.close();
		});
	}

	private populateTemplates(selectEl: HTMLSelectElement) {
		selectEl.empty();
		const templates = TEMPLATE_CATEGORIES[this.selectedCategory].templates;
		for (const t of templates) {
			const option = selectEl.createEl("option", { value: t, text: t });
			if (t === this.result.template) {
				option.selected = true;
			}
		}
		// 如果当前选中的模板不在这个类别中，选第一个
		if (!templates.includes(this.result.template) && templates.length > 0) {
			this.result.template = templates[0]!;
		}
	}

	private updateTemplateDropdown() {
		if (this.templateDropdownEl) {
			this.populateTemplates(this.templateDropdownEl);
		}
	}

	onClose() {
		this.onSubmit(this.result);
		this.contentEl.empty();
	}
}
