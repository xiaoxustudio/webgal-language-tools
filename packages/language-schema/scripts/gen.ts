// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck
import * as ts from "typescript";
import type { StateMap } from "../src/types";

enum TypePrefixValue {
	Type = "@T",
	Enum = "@E",
	EnumString = "@ES",
	Union = "@U",
	Nil = "@N",
	Array = "@A",
	Record = "@R"
}

export const TYPE_DEF_FILE_NAME = "index.d.ts";
export const OUTPUT_FILE_NAME = "src/state.generated.ts";

/**
 * 统一换行符为 `\n`。
 *
 * 生成器会把 `typeNode.getText()` 原样写进生成物，而 Windows 检出的
 * `index.d.ts` 是 CRLF、CI（Linux）是 LF。不归一化的话，同一份输入在
 * 两个平台会生成不同的文件，`gen:check` 在 Linux 上必然失败。
 */
const normalizeLineEndings = (text: string): string =>
	text.replace(/\r\n?/g, "\n");

export function generateStateTree(
	fileName: string,
	fileContent: string
): string {
	const sourceFile = ts.createSourceFile(
		fileName,
		normalizeLineEndings(fileContent),
		ts.ScriptTarget.Latest,
		true
	);

	const definitions = new Map<string, ts.Node>();

	ts.forEachChild(sourceFile, (node) => {
		if (
			ts.isInterfaceDeclaration(node) ||
			ts.isTypeAliasDeclaration(node) ||
			ts.isEnumDeclaration(node)
		) {
			definitions.set(node.name.text, node);
		}
	});

	function getNodeDescription(node: ts.Node): string {
		const fullText = sourceFile.getFullText();

		const trailingComments = ts.getTrailingCommentRanges(
			fullText,
			node.end
		);
		if (trailingComments && trailingComments.length > 0) {
			const comment = fullText
				.substring(trailingComments[0].pos, trailingComments[0].end)
				.trim();
			return comment.replace(/^\/\/|^\/\*|\*\/$/g, "").trim();
		}

		const jsDocTags = ts.getJSDocTags(node);
		if (jsDocTags.length > 0) {
			return jsDocTags
				.map(
					(tag) =>
						tag.tagName.text +
						(tag.comment ? " " + tag.comment : "")
				)
				.join("\n");
		}

		return "";
	}

	function parseProperty(prop: ts.PropertySignature): StateMap | null {
		if (!prop.name || !prop.type) {
			return null;
		}

		const key = prop.name.getText();
		const description = getNodeDescription(prop);
		const typeNode = prop.type;

		const typeKey = typeNode.getText();
		let value: StateMap | Record<string, StateMap> | string | undefined =
			undefined;

		if (ts.isTypeReferenceNode(typeNode)) {
			const typeName = typeNode.typeName.getText();
			const refNode = definitions.get(typeName);

			if (refNode) {
				if (ts.isInterfaceDeclaration(refNode)) {
					value = parseInterfaceOrType(refNode);
				} else if (ts.isTypeAliasDeclaration(refNode)) {
					value = `${TypePrefixValue.Nil}:${typeKey}`;
				} else if (ts.isEnumDeclaration(refNode)) {
					value = `${TypePrefixValue.EnumString}:${typeKey}`;
				}
			} else {
				value = typeKey;
			}
		} else if (ts.isTypeLiteralNode(typeNode)) {
			value = parseTypeLiteral(typeNode);
		} else if (ts.isArrayTypeNode(typeNode)) {
			value = `${TypePrefixValue.Type}:${typeKey}`;
		} else if (ts.isUnionTypeNode(typeNode)) {
			value = `${TypePrefixValue.Union}:${typeKey}`;
		} else {
			value = typeKey;
		}

		return {
			key,
			description,
			type: {
				key: typeKey,
				description
			},
			value
		};
	}

	function parseTypeLiteral(
		node: ts.TypeLiteralNode
	): Record<string, StateMap> {
		const result: Record<string, StateMap> = {};
		node.members.forEach((member) => {
			if (ts.isPropertySignature(member)) {
				const parsed = parseProperty(member);
				if (parsed) {
					result[parsed.key] = parsed;
				}
			}
		});
		return result;
	}

	function parseInterfaceOrType(
		node: ts.InterfaceDeclaration | ts.TypeAliasDeclaration
	): Record<string, StateMap> {
		const result: Record<string, StateMap> = {};

		let members: ts.NodeArray<ts.TypeElement> = [];
		if (ts.isInterfaceDeclaration(node)) {
			members = node.members;
		} else if (
			ts.isTypeAliasDeclaration(node) &&
			ts.isTypeLiteralNode(node.type)
		) {
			members = node.type.members;
		}

		members.forEach((member) => {
			if (ts.isPropertySignature(member)) {
				const parsed = parseProperty(member);
				if (parsed) {
					const Map = {
						Array: TypePrefixValue.Array,
						Record: TypePrefixValue.Record
					};
					const type = parsed.value
						? String(parsed.value).includes("[")
							? String(parsed.value).substring(
									0,
									String(parsed.value).indexOf("[")
								)
							: String(parsed.value).substring(
									0,
									String(parsed.value).indexOf("<")
								)
						: "";
					if (type) {
						if (type in Map) {
							parsed.value = `${Map[type]}:${parsed.value}`;
						} else if (!type.startsWith("@")) {
							parsed.value =
								TypePrefixValue.Type + ":" + parsed.value;
						}
					}
					result[parsed.key] = parsed;
				}
			}
		});

		return result;
	}

	const finalResult: Record<string, Record<string, StateMap>> = {};

	definitions.forEach((node, name) => {
		if (ts.isInterfaceDeclaration(node)) {
			finalResult[name] = parseInterfaceOrType(node);
		} else if (
			ts.isTypeAliasDeclaration(node) &&
			ts.isTypeLiteralNode(node.type)
		) {
			finalResult[name] = parseInterfaceOrType(node);
		}

		const commentRanges = ts.getJSDocCommentRanges(node, sourceFile.text);
		// 文件头（生成物的「请勿手改」注释，pos === 0）不是任何类型的说明：
		// 不加过滤的话，第一个声明会把文件头当成自己的 JSDoc。
		const attachedRanges = (commentRanges ?? []).filter(
			(range) => range.pos > 0
		);
		if (attachedRanges.length > 0) {
			// 取**离节点最近**的那条注释；取第一条会把更早的无关注释当成说明。
			const range = attachedRanges[attachedRanges.length - 1]!;
			const fullComment = sourceFile.text
				.substring(range.pos, range.end)
				.trim();
			const cleaned = fullComment
				// 先去掉块注释的开头 `/**` 与结尾 `*/`：逐行处理时
				// `*/` 会先被「去掉行首 *」吃掉一半，留下一个孤零零的 `/`
				.replace(/\/\*\*?/, "")
				.replace(/\*\/\s*$/, "")
				.split("\n")
				.map((line) => line.replace(/^\s*\*/, "").trim())
				.filter((line) => line.length > 0)
				.join("\n");
			finalResult[name] = {
				...finalResult[name],
				__WG$key: name,
				__WG$description: cleaned
			};
		}
	});
	finalResult["stage"] = finalResult["IStageState"];
	finalResult["userData"] = finalResult["IUserData"];
	delete finalResult["IStageState"];
	delete finalResult["IUserData"];

	const jsonStr = JSON.stringify(finalResult, null, "\t");
	const jsLike = jsonStr.replace(/^(\t*)"([^"]+)":/gm, "$1$2:");

	return jsLike;
}
