export const LAMP_KEY = "tome.lamp";

/** Runs before the page paints, so a lit room never flashes white. */
export const LAMP_SCRIPT = `try{var l=localStorage.getItem("${LAMP_KEY}");if(l==="on"||(l===null&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("lamplight")}catch(e){}`;
