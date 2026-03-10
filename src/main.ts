import { Plugin, App } from "obsidian";
import {
	InfographicGeneratorSettings,
	DEFAULT_SETTINGS,
	InfographicSettingTab,
} from "./settings";
import { CommandManager } from "./commands";
import { registerInfographicProcessor } from "./infographic-view";

interface ExtendedApp extends App {
	commands: {
		executeCommandById(id: string): void;
	};
}

export default class InfographicGeneratorPlugin extends Plugin {
	settings: InfographicGeneratorSettings;
	app: ExtendedApp;

	async onload() {
		await this.loadSettings();

		const commandManager = new CommandManager(this);
		commandManager.registerCommands();

		this.addRibbonIcon("image-plus", "生成信息图", (evt: MouseEvent) => {
			this.app.commands.executeCommandById(
				"infographic-generator:generate-infographic",
			);
		});

		this.registerEvent(
			this.app.workspace.on("editor-menu", (menu, editor, view) => {
				const hasSelection = editor.getSelection().trim().length > 0;

				menu.addItem((item) => {
					item.setTitle(
						hasSelection
							? "从选中内容生成信息图"
							: "从文档生成信息图",
					)
						.setIcon("image-plus")
						.onClick(() => {
							const commandId = hasSelection
								? "infographic-generator:generate-from-selection"
								: "infographic-generator:generate-infographic";
							this.app.commands.executeCommandById(commandId);
						});
				});
			}),
		);

		this.addSettingTab(new InfographicSettingTab(this.app, this));

		registerInfographicProcessor(this);
	}

	onunload() {}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData(),
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
