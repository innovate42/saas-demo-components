import path, {dirname, join} from "path";

/**
 * This function is used to resolve the absolute path of a package.
 * It is needed in projects that use Yarn PnP or are set up within a monorepo.
 */
function getAbsolutePath(value) {
    return dirname(require.resolve(join(value, "package.json")));
}

/** @type { import('@storybook/react-webpack5').StorybookConfig } */
const config = {
    // SB_STORIES=../src/stories/X.stories.js loads one story file (quicker, and skips stories whose deps aren't installed).
    stories: process.env.SB_STORIES ? [process.env.SB_STORIES] : ["../src/**/*.mdx", "../src/**/*.stories.@(js|jsx|mjs|ts|tsx)"],
    addons: [
        getAbsolutePath("@storybook/addon-onboarding"),
        getAbsolutePath("@storybook/addon-links"),
        getAbsolutePath("@storybook/addon-essentials"),
        getAbsolutePath("@storybook/addon-interactions"),
        "@storybook/addon-styling-webpack",
        path.resolve(__dirname, "addon-prompt"),
    ],
    framework: {
        name: getAbsolutePath("@storybook/react-webpack5"),
        options: {},
    },
    docs: {
        autodocs: "tag",
    },
    webpackFinal: async (config) => {
        config.module.rules.push({
            test: /\.(js|jsx|ts|tsx)$/,
            exclude: /node_modules/,
            use: {
                loader: require.resolve("swc-loader"),
                options: {
                    jsc: {
                        parser: { syntax: "typescript", tsx: true },
                        transform: { react: { runtime: "automatic" } }
                    }
                }
            }
        });

        config.resolve.alias = {
            ...config.resolve.alias,
            "react-native": "react-native-web",
            "@limio/design-system": path.resolve(
                __dirname,
                path.join("..", "packages", "design-system", "default")
            ),
            "@limio/currency": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "currency")
            ),
            "@limio/date": path.resolve(__dirname, path.join("..", "packages", "limio", "utils", "string")),
            "@limio/resources": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "resources")
            ),
            "@limio/sdk": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "sdk")
            ),
            "@limio/sdk/offers": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "sdk", "offers.js")
            ),
            "@limio/sdk/subscription": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "sdk", "subscription.js")
            ),
            "@limio/sdk/components": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "sdk", "src", "components")
            ),
            "@limio/internal-checkout-sdk": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "internal-checkout-sdk")
            ),
            "@limio/shop": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "shop")
            ),
            "@limio/utils": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "utils")
            ),
            "@limio/ui": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "ui")
            ),
            "@limio/shop-payment-manager": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "shop-payment-manager")
            ),
            "@limio/shop-redux": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "shop-redux")
            ),
            "@limio/form-lite": path.resolve(
                __dirname,
                path.join("..", "packages", "limio", "form-lite")
            ),
        };

        config.resolve.extensions = [...(config.resolve.extensions || []), ".ts", ".tsx"];

        // Ensure workspace root node_modules are resolvable for components
        // that declare external deps (e.g. @mui/material installed at workspace root)
        config.resolve.modules = [
            ...(config.resolve.modules || ["node_modules"]),
            path.resolve(__dirname, "..", "..", "node_modules"),
        ];

        return config;
    }
};

export default config;
