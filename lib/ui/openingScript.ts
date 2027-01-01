/**
 * What Today and Progress open on, kept beside the saved plan on this device. A page's own HTML is the same for everybody
 * and the plan is only on the phone, so without this the first photo has to wait for all of the app's code.
 * It never leaves the device, holds less than the saved plan itself does, and goes when that plan goes.
 */
export const OPENING_KEY = "easylean:opening";
/** The hours of lib/mealNow.ts, written out so this file stays free of the app's code. A test keeps them in step. */
const LUNCH = 11;
const DINNER = 16;
/** The style element the head script adds. Gone as soon as the real screen is drawn. */
export const OPENING_STYLE_ID = "opening-outline";

/** The screens that have room for the day pills: DAY_PILLS_FIT_CLASS in components/today/todayLayout.ts, the other way round. */
const PILLS_FIT = "(min-width:1024px),(min-width:360px) and (min-height:740px)";

/**
 * Runs in <head> before any bundle. It only adds one style (and asks for one picture), so React finds the page exactly as
 * the server wrote it. On Today it puts the photo in the outline: only for the phone's own date, and only one of our own
 * pictures, and only once the server has said that this is still that person's sign-in (`mine` in ./early.ts, which runs
 * first). Until then it only fetches the picture. On Progress it picks the outline's shape. Not in the demo or a filming
 * session, which have plans of their own.
 */
export const OPENING_SCRIPT =
  `try{var d=document,q=location.pathname;if((q=="/today"||q=="/progress")&&!/[?&](demo|film)=/.test(location.search)&&!sessionStorage.getItem("autopilot30:demo")&&!sessionStorage.getItem("autopilot30:filming")){` +
  `var o=JSON.parse(localStorage.getItem("${OPENING_KEY}")||"{}"),c="",b="";` +
  `if(q=="/today"){var n=new Date(),z=function(v){return("0"+v).slice(-2)},m=(o.days||{})[n.getFullYear()+"-"+z(n.getMonth()+1)+"-"+z(n.getDate())];` +
  `var h=n.getHours(),f=function(a,b){return a===undefined?b:a},u=m&&f(h>=${DINNER}?m.e:undefined,f(h>=${LUNCH}?m.l:undefined,m.p));` +
  `if(/^\\/meals\\/[\\w\\/-]+\\.webp$/.test(u)){var l=d.createElement("link");l.rel="preload";l.as="image";l.href=u;l.fetchPriority="high";d.head.appendChild(l);` +
  `b="div[data-opening-photo]{background:url("+u+") center/cover}";c=m.d?"@media ${PILLS_FIT}{div[data-opening-pills]{display:block}}":""}}` +
  `else if(o.w)c="div[data-outline-new]{display:none}div[data-outline-logged]{display:block}";` +
  `if(b||c){var s=d.createElement("style"),y=(window.__early||{}).mine;s.id="${OPENING_STYLE_ID}";s.textContent=y?c:b+c;d.head.appendChild(s);` +
  `if(b&&y)y.then(function(v){if(v)s.textContent=b+c})}}}catch(e){}`;
