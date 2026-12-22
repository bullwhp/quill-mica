export const extractActionItems = (md) => [...md.matchAll(/^[-*] \[ \] (.*)$/gm)].map((m) => m[1].trim())
