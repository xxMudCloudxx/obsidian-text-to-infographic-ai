import { App, Modal } from "obsidian";

export type ConfirmAction = "overwrite" | "append" | "cancel";

export class ConfirmOverwriteModal extends Modal {
	private onSubmit: (action: ConfirmAction) => void;

	constructor(app: App, onSubmit: (action: ConfirmAction) => void) {
		super(app);
		this.onSubmit = onSubmit;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl("h3", { text: "⚠️ 已有信息图代码块" });
		contentEl.createEl("p", {
			text: "该位置已存在 infographic 代码块，请选择操作：",
		});

		const buttonDiv = contentEl.createDiv({
			cls: "infographic-confirm-buttons",
		});

		const overwriteBtn = buttonDiv.createEl("button", {
			text: "覆盖",
			cls: "mod-warning",
		});
		overwriteBtn.addEventListener("click", () => {
			this.onSubmit("overwrite");
			this.close();
		});

		const appendBtn = buttonDiv.createEl("button", { text: "在下方新增" });
		appendBtn.addEventListener("click", () => {
			this.onSubmit("append");
			this.close();
		});

		const cancelBtn = buttonDiv.createEl("button", { text: "取消" });
		cancelBtn.addEventListener("click", () => {
			this.onSubmit("cancel");
			this.close();
		});
	}

	onClose() {
		this.contentEl.empty();
	}
}
