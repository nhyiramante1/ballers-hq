// Learn more: https://docs.expo.dev/guides/monorepos/
const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Metro only watches the app folder by default, so edits to packages/shared would not
// trigger a reload and its sources would not resolve.
config.watchFolders = [workspaceRoot];

// pnpm does not hoist, so resolution has to check the workspace root too.
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

// pnpm's node_modules is a tree of symlinks; without this Metro resolves the same
// package through two paths and you get duplicate React copies.
config.resolver.unstable_enableSymlinks = true;
config.resolver.disableHierarchicalLookup = true;

module.exports = config;
