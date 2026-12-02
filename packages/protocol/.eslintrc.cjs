/**@type import("eslint").Linter.Config  */
module.exports = {
	extends: ["../../.eslintrc.json"],
	ignorePatterns: [".eslintrc.cjs"],
	parserOptions: {
		project: ["./tsconfig.eslint.json"],
		tsconfigRootDir: __dirname
	}
};
