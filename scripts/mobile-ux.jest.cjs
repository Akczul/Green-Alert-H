const path = require("node:path");
const root = path.resolve(__dirname, "../apps/mobile");
module.exports = {
  rootDir: root,
  preset: require.resolve(
    "../apps/mobile/node_modules/jest-expo/jest-preset.js",
  ),
  roots: [root, path.resolve(__dirname, "../tests/mobile-ux")],
  testMatch: ["**/tests/mobile-ux/**/*.test.js"],
  modulePaths: [path.join(root, "node_modules")],
  testTimeout: 15000,
  clearMocks: true,
};
