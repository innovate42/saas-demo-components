// Storybook stand-in for the shop's app config. Stories can set window.__LIMIO_APP_CONFIG.
export function getAppConfigValue(path) {
  const config = (typeof window !== "undefined" && window.__LIMIO_APP_CONFIG) || {}
  return path.reduce((acc, key) => (acc == null ? undefined : acc[key]), config)
}
