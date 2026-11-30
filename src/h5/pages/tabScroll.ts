export interface TabRoute {
  page: string
  root: boolean
}

/** 离开根 Tab 前记下当时的文档滚动。页面隐藏后 scrollY 会被夹成 0，不能再读。 */
export function rememberTabScroll(positions: Record<string, number>, prev: TabRoute, next: TabRoute, scrollY: number) {
  if (prev.page === next.page && prev.root === next.root) return
  if (prev.root) positions[prev.page] = scrollY
}

/** 根 Tab 回到自己的位置，子页从顶部进入，避免继承上一页的滚动。 */
export function tabScrollTarget(root: boolean, positions: Readonly<Record<string, number>>, page: string) {
  return root ? (positions[page] ?? 0) : 0
}
