/** 移动端公共组件入口。业务页面不直接依赖其他页面的 UI 实现。 */

export { mobileContainer, mobileDialog, mobileToast, showFailure } from './components/feedback'
export { Icon } from './components/Icon'
export { LocalErrorBoundary } from './components/LocalErrorBoundary'
export { MobileListView } from './components/MobileListView'
export { StatRing } from './components/metrics'
export { OfflineBanner } from './components/OfflineBanner'
export { Page, type PageSearchConfig } from './components/Page'
export { PageTopBar } from './components/PageTopBar'
export { PullRefresh } from './components/PullRefresh'
export {
  Card,
  DetailList,
  Empty,
  Failure,
  Loading,
  Notice,
  SectionHeading,
  StatusTag,
} from './components/primitives'
export { Choice, CompactSwitch, FilterOptions, SearchFilterBar, Sheet } from './components/selection'
export { useVisible } from './hooks/useVisible'
