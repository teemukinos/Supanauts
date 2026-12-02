// Keep startup scripts in a server-safe module, outside client component exports.
export const themeScript = `try{var t=localStorage.getItem('supanauts-theme')||'system';document.documentElement.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;}catch{document.documentElement.dataset.theme='dark';}`;
// Restore the current visit's motion preference before animated content mounts.
export const motionScript = `try{document.documentElement.dataset.motion=sessionStorage.getItem('supanauts-motion')==='paused'?'paused':'playing';}catch{}`;
