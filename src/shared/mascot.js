// 墨墨：一滴会听的墨。装饰性角色，所有姿势共用同一套身体，只换手脚与表情。
// 只返回呈现用的 SVG；互动（眼睛跟随、点按反应）由 app 层统一挂载。
const body =
  '<path class="momo-body" d="M50 14C61 31 79 44 79 62c0 17-13 29-29 29S21 79 21 62c0-18 18-31 29-48Z"/>' +
  '<path class="momo-shine" d="M37 48c2-6 6-11 9-15"/>';
const eyes = (closed) =>
  closed
    ? '<path class="momo-lid" d="M36 61q5 4 9 0M55 61q5 4 9 0"/>'
    : '<g class="momo-eyes"><circle class="momo-white" cx="40" cy="60" r="8"/><circle class="momo-white" cx="60" cy="60" r="8"/><g class="momo-pupils"><circle cx="40" cy="60" r="3.8"/><circle cx="60" cy="60" r="3.8"/></g></g>';
const face = (closed = false, mouth = "M45 73q5 4 10 0") =>
  `${eyes(closed)}<ellipse class="momo-cheek" cx="32" cy="70" rx="4.5" ry="2.6"/><ellipse class="momo-cheek" cx="68" cy="70" rx="4.5" ry="2.6"/><path class="momo-mouth" d="${mouth}"/>`;
const feet =
  '<path class="momo-limb" d="M41 89l-3 8M59 89l3 8"/><path class="momo-foot" d="M33 98h8M59 98h8"/>';

const POSES = {
  // 手指对准下方按钮；按钮被悬停时手指按下去。
  point: `${feet}<path class="momo-limb" d="M23 66q-8 4-8 13"/>${body}${face()}<g class="momo-pointer"><path class="momo-limb" d="M77 64q12 6 16 22"/><circle class="momo-tip" cx="93" cy="88" r="3.4"/></g>`,
  wave: `${feet}<path class="momo-limb" d="M23 66q-8 4-8 13"/>${body}${face(false, "M44 72q6 6 12 0")}<g class="momo-wave"><path class="momo-limb" d="M77 60q10-6 12-20"/><circle class="momo-tip" cx="89" cy="38" r="3.6"/></g>`,
  // 弯腰背东西：双手向上托住背上的组件。
  carry: `<g class="momo-lean">${feet}${body}${face(false, "M45 74q5-3 10 0")}<path class="momo-limb" d="M25 52Q14 34 22 18M75 52q11-18 3-34"/><circle class="momo-tip" cx="22" cy="17" r="3.4"/><circle class="momo-tip" cx="78" cy="17" r="3.4"/><path class="momo-sweat" d="M82 40q3 5 0 8q-3-3 0-8Z"/></g>`,
  // 仰躺：双手枕头，翘着腿。
  lie: `<g transform="rotate(-90 50 56)"><path class="momo-limb" d="M41 89q-6 6-14 4M59 89q8 2 10-8"/>${body}${face(true, "M45 73q5 3 10 0")}<path class="momo-limb" d="M24 54q-10-12-2-22M76 54q10-12 2-22"/></g><text class="momo-z" x="74" y="22">z</text><text class="momo-z" x="84" y="12">z</text>`,
  // 从边缘探头：双手扒住下沿。
  peek: `${body}${face()}<path class="momo-limb" d="M30 88v8M70 88v8"/><circle class="momo-tip" cx="30" cy="97" r="4"/><circle class="momo-tip" cx="70" cy="97" r="4"/>`,
  // 戴着耳机，闭眼跟着节奏摇。
  listen: `${feet}<path class="momo-limb" d="M23 66q-8 4-8 13M77 66q8 4 8 13"/>${body}${face(true, "M44 72q6 5 12 0")}<path class="momo-phones" d="M24 60q0-30 26-31t26 31"/><rect class="momo-cup" x="17" y="56" width="10" height="16" rx="5"/><rect class="momo-cup" x="73" y="56" width="10" height="16" rx="5"/>`,
};

export function mascot(pose = "wave", extra = "") {
  return `<span class="momo momo-${pose}" data-momo="${pose}" aria-hidden="true" ${extra}><svg viewBox="0 0 100 104" focusable="false">${POSES[pose] || POSES.wave}</svg></span>`;
}

// 背着东西的墨墨：物件放在高举的双手上方。
export function mascotCarrying(item, extra = "") {
  return `<span class="momo-carry" aria-hidden="true"><span class="momo-load">${item}</span>${mascot("carry", extra)}</span>`;
}
