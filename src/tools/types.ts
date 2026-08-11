export type Tool = {
  id: string
  name: string
  blurb: string
  tag: string
  mount: (root: HTMLElement) => void | (() => void)
}
