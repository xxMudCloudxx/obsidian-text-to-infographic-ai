import { MarkdownRenderChild } from "obsidian";
import { Infographic } from "@antv/infographic";
import type InfographicGeneratorPlugin from "./main";

interface DslSyntaxError {
	line?: number;
	message?: string;
	code?: string;
	path?: string;
}

class InfographicRenderChild extends MarkdownRenderChild {
	private instance: Infographic | null = null;
	private errorListener: ((errors: unknown) => void) | null = null;
	private hasRenderError = false;

	constructor(
		containerEl: HTMLElement,
		private dsl: string,
	) {
		super(containerEl);
	}

	onload() {
		try {
			this.hasRenderError = false;
			this.instance = new Infographic(this.dsl);
			this.errorListener = (errors: unknown) => {
				this.hasRenderError = true;
				const detail = this.formatErrorDetail(errors);
				this.showErrorCard(detail);
			};
			this.instance.on("error", this.errorListener);
			this.instance.render({ container: this.containerEl });

			if (this.hasRenderError) {
				return;
			}

			// Some invalid DSL inputs may fail silently (no throw, no SVG output).
			// Detect empty render result and surface a structured error card.
			const hasSvg = this.containerEl.querySelector("svg") !== null;
			if (!hasSvg) {
				this.showErrorCard("渲染结果为空，可能是 DSL 语法无效");
			}
		} catch (err) {
			this.showErrorCard(
				err instanceof Error ? err.message : String(err),
			);
		}
	}

	private formatErrorDetail(errors: unknown): string {
		if (Array.isArray(errors)) {
			const typed = errors as DslSyntaxError[];
			if (typed.length === 0) {
				return "检测到 DSL 错误，但错误列表为空";
			}

			return typed
				.map((err) => {
					const line = err.line ? `行 ${err.line}` : "未知行";
					const message = err.message ?? "未知语法错误";
					const code = err.code ? ` (code: ${err.code})` : "";
					const path = err.path ? ` @ ${err.path}` : "";
					return `${line}: ${message}${code}${path}`;
				})
				.join(" | ");
		}

		if (errors instanceof Error) {
			return errors.message;
		}

		return String(errors);
	}

	private showErrorCard(detail: string) {
		this.containerEl.empty();
		const errorBox = this.containerEl.createDiv({
			cls: "infographic-error-box",
		});
		errorBox.createEl("div", {
			cls: "infographic-error-icon",
			text: "⚠️",
		});
		errorBox.createEl("p", {
			text: "信息图渲染失败，DSL 语法可能有误",
			cls: "infographic-error-title",
		});
		errorBox.createEl("p", {
			text: detail,
			cls: "infographic-error-detail",
		});
		const details = errorBox.createEl("details", {
			cls: "infographic-error-details",
		});
		details.createEl("summary", { text: "查看原始 DSL" });
		details.createEl("pre", {
			text: this.dsl,
			cls: "infographic-render-fallback",
		});
	}

	onunload() {
		try {
			if (this.instance && this.errorListener) {
				this.instance.off("error", this.errorListener);
			}
			this.instance?.destroy();
		} catch {
			// ignore cleanup errors
		}
		this.errorListener = null;
		this.instance = null;
	}
}

export function registerInfographicProcessor(
	plugin: InfographicGeneratorPlugin,
) {
	plugin.registerMarkdownCodeBlockProcessor(
		"infographic",
		(source, el, ctx) => {
			const container = el.createDiv({
				cls: "infographic-render-container",
			});

			const trimmed = source.trim();
			if (!trimmed) {
				container.createEl("p", {
					text: "⚠️ 信息图代码块为空",
					cls: "infographic-render-error",
				});
				return;
			}

			// Check for loading placeholder
			if (trimmed.startsWith("infographic loading")) {
				const loadingDiv = container.createDiv({
					cls: "infographic-loading",
				});
				loadingDiv.createEl("div", {
					cls: "infographic-loading-spinner",
				});
				loadingDiv.createEl("p", { text: "🔄 正在生成信息图..." });
				return;
			}

			const child = new InfographicRenderChild(container, trimmed);
			ctx.addChild(child);
		},
	);
}
