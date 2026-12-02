// Storybook stand-in: logs the order instead of sending it.
export async function sendOrder(order) {
  console.log("[Storybook] sendOrder", order)
  return { success: true }
}
