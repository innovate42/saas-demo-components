import { useComponentProps } from "@limio/sdk"
import { getPropsFromPackageJson } from "@limio/components/helpers"
import packageData from "./package.json"
import type { CartItemsProps } from "./types"

export function useComponentStaticProps(): CartItemsProps {
  const defaultComponentProps = getPropsFromPackageJson(packageData)
  const componentProps = useComponentProps<CartItemsProps>(defaultComponentProps)
  return componentProps
}
