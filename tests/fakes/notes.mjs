export const extractActionItems = (md) => md.split('\n').filter((l) => /^- \[[ x]\]/.test(l))
