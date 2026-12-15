import React from "react"
import { LimioProvider, ComponentContext } from "@limio/sdk"
import TfHome from "../../../components/TF-HOME"

export default {
    title: "Tom Ferry/Home",
    component: TfHome,
    parameters: { layout: "fullscreen" },
    tags: ["autodocs"],
    decorators: [
        (Story, context) => (
            <LimioProvider>
                <ComponentContext.Provider value={context.args}>
                    <Story />
                </ComponentContext.Provider>
            </LimioProvider>
        ),
    ],
}

export const Default = { args: {} }

export const CustomLoginRoute = {
    args: {
        loginUrl: "/account",
        loginLabel: "Sign In",
        openLoginInNewTab: true,
    },
}
