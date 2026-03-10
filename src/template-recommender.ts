import { ContentStructure } from "./content-extractor";

export interface TemplateRecommendation {
	primary: string;
	alternatives: string[];
	reason: string;
	category: TemplateCategory;
}

export type TemplateCategory =
	| "list"
	| "sequence"
	| "compare"
	| "hierarchy"
	| "chart"
	| "relation"
	| "mindmap";

export const TEMPLATE_CATEGORIES: Record<
	TemplateCategory,
	{ label: string; templates: string[] }
> = {
	list: {
		label: "列表",
		templates: [
			"list-grid-badge-card",
			"list-grid-candy-card-lite",
			"list-grid-ribbon-card",
			"list-row-horizontal-icon-arrow",
			"list-column-done-list",
			"list-column-simple-vertical-arrow",
			"list-column-vertical-icon-arrow",
			"list-sector-plain-text",
			"list-waterfall-badge-card",
			"list-waterfall-compact-card",
			"list-zigzag-down-compact-card",
			"list-zigzag-down-simple",
			"list-zigzag-up-compact-card",
			"list-zigzag-up-simple",
		],
	},
	sequence: {
		label: "流程/时间线",
		templates: [
			"sequence-timeline-simple",
			"sequence-timeline-rounded-rect-node",
			"sequence-snake-steps-compact-card",
			"sequence-snake-steps-simple",
			"sequence-snake-steps-underline-text",
			"sequence-ascending-steps",
			"sequence-ascending-stairs-3d-underline-text",
			"sequence-stairs-front-compact-card",
			"sequence-stairs-front-pill-badge",
			"sequence-roadmap-vertical-plain-text",
			"sequence-roadmap-vertical-simple",
			"sequence-circular-simple",
			"sequence-funnel-simple",
			"sequence-pyramid-simple",
			"sequence-color-snake-steps-horizontal-icon-line",
			"sequence-horizontal-zigzag-underline-text",
			"sequence-zigzag-steps-underline-text",
			"sequence-mountain-underline-text",
			"sequence-cylinders-3d-simple",
			"sequence-filter-mesh-simple",
			"sequence-zigzag-pucks-3d-simple",
			"sequence-interaction-default-badge-card",
			"sequence-interaction-default-animated-badge-card",
		],
	},
	compare: {
		label: "对比",
		templates: [
			"compare-binary-horizontal-badge-card-arrow",
			"compare-binary-horizontal-simple-fold",
			"compare-binary-horizontal-underline-text-vs",
			"compare-swot",
			"compare-quadrant-quarter-simple-card",
			"compare-quadrant-quarter-circular",
			"compare-hierarchy-left-right-circle-node-pill-badge",
		],
	},
	hierarchy: {
		label: "层级/树",
		templates: [
			"hierarchy-structure",
			"hierarchy-tree-curved-line-rounded-rect-node",
			"hierarchy-tree-tech-style-badge-card",
			"hierarchy-tree-tech-style-capsule-item",
		],
	},
	mindmap: {
		label: "思维导图",
		templates: [
			"hierarchy-mindmap-branch-gradient-capsule-item",
			"hierarchy-mindmap-level-gradient-compact-card",
		],
	},
	chart: {
		label: "图表",
		templates: [
			"chart-bar-plain-text",
			"chart-column-simple",
			"chart-line-plain-text",
			"chart-pie-compact-card",
			"chart-pie-donut-pill-badge",
			"chart-pie-donut-plain-text",
			"chart-pie-plain-text",
			"chart-wordcloud",
		],
	},
	relation: {
		label: "关系图",
		templates: [
			"relation-dagre-flow-tb-badge-card",
			"relation-dagre-flow-tb-simple-circle-node",
			"relation-dagre-flow-tb-animated-badge-card",
			"relation-dagre-flow-tb-animated-simple-circle-node",
		],
	},
};

export class TemplateRecommender {
	recommend(structure: ContentStructure): TemplateRecommendation {
		switch (structure.contentType) {
			case "steps":
				return {
					primary: "sequence-snake-steps-compact-card",
					alternatives: [
						"sequence-timeline-simple",
						"sequence-roadmap-vertical-simple",
						"sequence-ascending-steps",
					],
					reason: "检测到步骤/流程类内容",
					category: "sequence",
				};

			case "timeline":
				return {
					primary: "sequence-timeline-simple",
					alternatives: [
						"sequence-roadmap-vertical-simple",
						"sequence-snake-steps-compact-card",
					],
					reason: "检测到时间线相关内容",
					category: "sequence",
				};

			case "comparison":
				return {
					primary: "compare-binary-horizontal-badge-card-arrow",
					alternatives: [
						"compare-swot",
						"compare-binary-horizontal-simple-fold",
					],
					reason: "检测到对比类内容",
					category: "compare",
				};

			case "hierarchy":
				return {
					primary: "hierarchy-mindmap-branch-gradient-capsule-item",
					alternatives: [
						"hierarchy-tree-tech-style-badge-card",
						"hierarchy-structure",
					],
					reason: "检测到多层级标题结构",
					category: "mindmap",
				};

			case "data":
				return {
					primary: "chart-bar-plain-text",
					alternatives: [
						"chart-column-simple",
						"chart-pie-compact-card",
					],
					reason: "检测到包含表格数据",
					category: "chart",
				};

			case "list":
				return {
					primary: "list-grid-badge-card",
					alternatives: [
						"list-row-horizontal-icon-arrow",
						"list-waterfall-badge-card",
					],
					reason: "检测到列表类内容",
					category: "list",
				};

			default:
				return {
					primary: "list-row-horizontal-icon-arrow",
					alternatives: [
						"hierarchy-mindmap-branch-gradient-capsule-item",
						"sequence-timeline-simple",
					],
					reason: "综合内容，推荐通用列表模板",
					category: "list",
				};
		}
	}
}
