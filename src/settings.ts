import { App, PluginSettingTab, Setting } from "obsidian";
import type InfographicGeneratorPlugin from "./main";

export type LLMProtocol = "openai-compatible" | "anthropic" | "gemini";

export interface InfographicGeneratorSettings {
	// LLM 配置
	protocol: LLMProtocol;
	apiKey: string;
	model: string;
	baseUrl: string;
	maxTokens: number;

	// 生成配置
	defaultTheme: "default" | "dark" | "rough";
	autoRecommendTemplate: boolean;
	maxItems: number;

	// 写入配置
	insertPosition: "cursor" | "end";
	confirmOverwrite: boolean;
}

export const DEFAULT_SETTINGS: InfographicGeneratorSettings = {
	protocol: "openai-compatible",
	apiKey: "",
	model: "gpt-4o",
	baseUrl: "https://api.openai.com/v1",
	maxTokens: 2048,
	defaultTheme: "default",
	autoRecommendTemplate: true,
	maxItems: 8,
	insertPosition: "end",
	confirmOverwrite: true,
};

export class InfographicSettingTab extends PluginSettingTab {
	plugin: InfographicGeneratorPlugin;

	constructor(app: App, plugin: InfographicGeneratorPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl("h2", { text: "Infographic Generator 设置" });

		// ── LLM 配置 ──
		containerEl.createEl("h3", { text: "LLM 配置" });

		new Setting(containerEl)
			.setName("协议")
			.setDesc("选择 API 原生协议：OpenAI 兼容 / Anthropic / Gemini")
			.addDropdown((dropdown) =>
				dropdown
					.addOption("openai-compatible", "OpenAI 兼容")
					.addOption("anthropic", "Anthropic Messages")
					.addOption("gemini", "Gemini GenerateContent")
					.setValue(this.plugin.settings.protocol)
					.onChange(async (value) => {
						this.plugin.settings.protocol = value as LLMProtocol;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("API Base URL")
			.setDesc(
				"按协议填写基础地址。例如 OpenAI: https://api.openai.com/v1；Anthropic: https://api.anthropic.com/v1；Gemini: https://generativelanguage.googleapis.com/v1beta",
			)
			.addText((text) =>
				text
					.setPlaceholder("https://api.openai.com/v1")
					.setValue(this.plugin.settings.baseUrl)
					.onChange(async (value) => {
						this.plugin.settings.baseUrl = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("API Key")
			.setDesc("你的 LLM API Key")
			.addText((text) => {
				text.setPlaceholder("sk-...")
					.setValue(this.plugin.settings.apiKey)
					.onChange(async (value) => {
						this.plugin.settings.apiKey = value;
						await this.plugin.saveSettings();
					});
				text.inputEl.type = "password";
			});

		new Setting(containerEl)
			.setName("模型")
			.setDesc("使用的模型名称")
			.addText((text) =>
				text
					.setPlaceholder("gpt-4o")
					.setValue(this.plugin.settings.model)
					.onChange(async (value) => {
						this.plugin.settings.model = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("最大 Token 数")
			.setDesc("LLM 回复的最大 token 数")
			.addText((text) =>
				text
					.setPlaceholder("2048")
					.setValue(String(this.plugin.settings.maxTokens))
					.onChange(async (value) => {
						const num = parseInt(value);
						if (!isNaN(num) && num > 0) {
							this.plugin.settings.maxTokens = num;
							await this.plugin.saveSettings();
						}
					}),
			);

		// ── 生成配置 ──
		containerEl.createEl("h3", { text: "生成配置" });

		new Setting(containerEl)
			.setName("默认主题")
			.setDesc("信息图的默认主题风格")
			.addDropdown((dropdown) =>
				dropdown
					.addOption("default", "默认（浅色）")
					.addOption("dark", "暗色")
					.addOption("rough", "手绘风格")
					.setValue(this.plugin.settings.defaultTheme)
					.onChange(async (value) => {
						this.plugin.settings.defaultTheme = value as
							| "default"
							| "dark"
							| "rough";
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("自动推荐模板")
			.setDesc("根据内容结构自动推荐合适的模板")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoRecommendTemplate)
					.onChange(async (value) => {
						this.plugin.settings.autoRecommendTemplate = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("最大数据项数")
			.setDesc("控制信息图的数据项数量上限（3-15）")
			.addSlider((slider) =>
				slider
					.setLimits(3, 15, 1)
					.setValue(this.plugin.settings.maxItems)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.maxItems = value;
						await this.plugin.saveSettings();
					}),
			);

		// ── 写入配置 ──
		containerEl.createEl("h3", { text: "写入配置" });

		new Setting(containerEl)
			.setName("默认插入位置")
			.setDesc("生成的代码块默认插入位置")
			.addDropdown((dropdown) =>
				dropdown
					.addOption("end", "文档末尾")
					.addOption("cursor", "光标位置")
					.setValue(this.plugin.settings.insertPosition)
					.onChange(async (value) => {
						this.plugin.settings.insertPosition = value as
							| "cursor"
							| "end";
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("覆盖前确认")
			.setDesc("当插入位置已有 infographic 代码块时弹出确认")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.confirmOverwrite)
					.onChange(async (value) => {
						this.plugin.settings.confirmOverwrite = value;
						await this.plugin.saveSettings();
					}),
			);
	}
}
