// Metro config for a pnpm workspace: pnpm symlinks workspace packages into
// node_modules instead of hoisting them, so Metro needs to be told to
// follow symlinks and to also look in the workspace root's node_modules.
// https://docs.expo.dev/guides/monorepos/
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];
// Deliberately NOT setting disableHierarchicalLookup: pnpm gives each
// package its own nested node_modules for its own dependencies (e.g.
// @expo/metro-runtime's own @expo/log-box symlink), and disabling
// hierarchical lookup breaks Metro's ability to find those — it should
// only widen the search (workspace root), not narrow it.
config.resolver.unstable_enableSymlinks = true;

module.exports = config;
