export const MENU_KEY = "simorgh-menu";
export const MENU_SCRIPT = `try{var m=JSON.parse(localStorage.getItem("${MENU_KEY}")||"{}");if(m[m.last])document.documentElement.dataset.mini=""}catch(e){}`;
